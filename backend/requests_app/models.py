import uuid
from datetime import timedelta
from django.conf import settings
from django.db import models
from django.utils import timezone
from core.constants import BLOOD_GROUP_CHOICES, DEFAULT_STATE, resolve_coordinates


class BloodRequest(models.Model):
    """Blood request posted by a Requester. Never publicly exposes requester private phone or home address."""

    class Urgency(models.TextChoices):
        LOW = 'LOW', 'Low (Planned)'
        MODERATE = 'MODERATE', 'Moderate'
        HIGH = 'HIGH', 'High'
        CRITICAL = 'CRITICAL', 'Critical'

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        SEARCHING = 'SEARCHING', 'Searching'
        RESPONSES_RECEIVED = 'RESPONSES_RECEIVED', 'Responses Received'
        BLOOD_BANK_CONTACTED = 'BLOOD_BANK_CONTACTED', 'Blood Bank Contacted'
        FULFILLED = 'FULFILLED', 'Fulfilled'
        CANCELLED = 'CANCELLED', 'Cancelled'
        EXPIRED = 'EXPIRED', 'Expired'

    class ContactPreference(models.TextChoices):
        IN_APP = 'IN_APP', 'In-App Messaging'
        HOSPITAL_DESK = 'HOSPITAL_DESK', 'Hospital Blood Bank Desk'
        EMAIL = 'EMAIL', 'Email (Approved Channels)'

    ACTIVE_STATUSES = (
        Status.PENDING,
        Status.SEARCHING,
        Status.RESPONSES_RECEIVED,
        Status.BLOOD_BANK_CONTACTED,
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    requester = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='blood_requests',
    )
    blood_group = models.CharField(max_length=5, choices=BLOOD_GROUP_CHOICES, db_index=True)
    units_required = models.PositiveSmallIntegerField()
    state = models.CharField(max_length=100, default=DEFAULT_STATE, db_index=True)
    district = models.CharField(max_length=100, db_index=True)
    city = models.CharField(max_length=100, db_index=True)
    locality = models.CharField(max_length=150, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    hospital_name = models.CharField(max_length=200)
    hospital_address = models.TextField(blank=True)
    hospital_contact = models.CharField(max_length=120)
    contact_preference = models.CharField(
        max_length=25,
        choices=ContactPreference.choices,
        default=ContactPreference.IN_APP,
    )
    required_date = models.DateField(db_index=True)
    urgency = models.CharField(max_length=20, choices=Urgency.choices, default=Urgency.HIGH, db_index=True)
    description = models.TextField(blank=True)

    status = models.CharField(
        max_length=25,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    duplicate_flag = models.BooleanField(default=False, db_index=True)
    duplicate_of = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='flagged_duplicates',
    )
    expires_at = models.DateTimeField(db_index=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['blood_group', 'state', 'district', 'status']),
            models.Index(fields=['city', 'status']),
            models.Index(fields=['requester', 'status']),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(units_required__gte=1) & models.Q(units_required__lte=20),
                name='valid_units_required_range',
            )
        ]

    def save(self, *args, **kwargs):
        self.state = DEFAULT_STATE
        if self.latitude is None or self.longitude is None:
            coords = resolve_coordinates(self.district, city=self.city, locality=self.locality)
            if coords:
                self.latitude, self.longitude = coords
        if not self.expires_at:
            expiry_days = getattr(settings, 'REQUEST_EXPIRY_DAYS', 7)
            self.expires_at = timezone.now() + timedelta(days=expiry_days)
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.blood_group} ({self.units_required}u) - {self.hospital_name}, {self.city}'


class DonorResponse(models.Model):
    """Tracks donor notifications and explicit Accept/Decline decisions per blood request."""

    class ResponseStatus(models.TextChoices):
        NOTIFIED = 'NOTIFIED', 'Notified'
        ACCEPTED = 'ACCEPTED', 'Accepted'
        DECLINED = 'DECLINED', 'Declined'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    blood_request = models.ForeignKey(
        BloodRequest,
        on_delete=models.CASCADE,
        related_name='responses',
    )
    donor = models.ForeignKey(
        'donors.DonorProfile',
        on_delete=models.CASCADE,
        related_name='responses',
    )
    status = models.CharField(
        max_length=20,
        choices=ResponseStatus.choices,
        default=ResponseStatus.NOTIFIED,
        db_index=True,
    )
    message = models.TextField(blank=True)
    contact_shared_with_requester = models.BooleanField(default=False)
    responded_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        constraints = [
            models.UniqueConstraint(
                fields=['blood_request', 'donor'],
                name='unique_donor_response_per_request',
            )
        ]
        indexes = [
            models.Index(fields=['blood_request', 'status']),
            models.Index(fields=['donor', 'status']),
        ]

    def __str__(self):
        return f'{self.donor.anonymized_display_name} -> {self.blood_request_id} ({self.status})'
