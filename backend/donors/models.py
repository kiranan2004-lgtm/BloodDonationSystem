import uuid
from django.conf import settings
from django.db import models
from core.constants import BLOOD_GROUP_CHOICES, DEFAULT_STATE, resolve_coordinates


class DonorProfile(models.Model):
    """Voluntary donor profile. Never assumes availability or medical eligibility."""

    class ContactMethod(models.TextChoices):
        IN_APP = 'IN_APP', 'In-App Notification'
        EMAIL = 'EMAIL', 'Email (Consent-based)'
        PHONE = 'PHONE', 'Phone (Consent-based)'

    class VerificationStatus(models.TextChoices):
        PENDING = 'PENDING', 'Pending Review'
        VERIFIED = 'VERIFIED', 'Verified'
        REJECTED = 'REJECTED', 'Rejected'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='donor_profile',
    )
    blood_group = models.CharField(max_length=5, choices=BLOOD_GROUP_CHOICES, db_index=True)
    state = models.CharField(max_length=100, default=DEFAULT_STATE, db_index=True)
    district = models.CharField(max_length=100, db_index=True)
    city = models.CharField(max_length=100, db_index=True)
    locality = models.CharField(max_length=150, blank=True, db_index=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    preferred_contact_method = models.CharField(
        max_length=20,
        choices=ContactMethod.choices,
        default=ContactMethod.IN_APP,
    )
    # Explicit opt-in flags: never assume a registered user is available or eligible
    is_available = models.BooleanField(default=False, db_index=True)
    notifications_enabled = models.BooleanField(default=False, db_index=True)
    consent_to_requests = models.BooleanField(default=False, db_index=True)
    location_discovery_enabled = models.BooleanField(default=True, db_index=True)
    consent_updated_at = models.DateTimeField(null=True, blank=True)

    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING,
        db_index=True,
    )
    verification_notes = models.TextField(blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='verified_donors',
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    last_donation_date = models.DateField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['blood_group', 'state', 'district', 'is_available', 'notifications_enabled']),
            models.Index(fields=['city', 'blood_group']),
            models.Index(fields=['verification_status']),
        ]

    def save(self, *args, **kwargs):
        self.state = DEFAULT_STATE
        if self.latitude is None or self.longitude is None:
            coords = resolve_coordinates(self.district, city=self.city, locality=self.locality)
            if coords:
                self.latitude, self.longitude = coords
        super().save(*args, **kwargs)

    @property
    def anonymized_display_name(self):
        parts = self.user.full_name.strip().split()
        if not parts:
            return 'Voluntary Donor'
        if len(parts) == 1:
            return parts[0]
        return f'{parts[0]} {parts[-1][0].upper()}.'

    def __str__(self):
        return f'{self.anonymized_display_name} ({self.blood_group} - {self.city})'


class DonationRecord(models.Model):
    """Voluntary donation log recorded by donors after donating at a licensed blood bank."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    donor = models.ForeignKey(DonorProfile, on_delete=models.CASCADE, related_name='donation_records')
    blood_request = models.ForeignKey(
        'requests_app.BloodRequest',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='donation_records',
    )
    blood_bank_name = models.CharField(max_length=200)
    city = models.CharField(max_length=100)
    donation_date = models.DateField()
    units_donated = models.PositiveSmallIntegerField(default=1)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-donation_date', '-created_at']
        constraints = [
            models.CheckConstraint(
                condition=models.Q(units_donated__gte=1) & models.Q(units_donated__lte=5),
                name='valid_units_donated_range',
            )
        ]

    def __str__(self):
        return f'{self.donor.anonymized_display_name} - {self.donation_date} ({self.blood_bank_name})'
