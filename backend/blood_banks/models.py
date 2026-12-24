from datetime import timedelta
import os
import uuid
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone
from core.constants import BLOOD_GROUP_CHOICES, DEFAULT_STATE, resolve_coordinates


def validate_verification_document(value):
    """Validate uploaded verification document extension and file size."""
    ext = os.path.splitext(value.name)[1].lower()
    allowed = getattr(settings, 'ALLOWED_VERIFICATION_EXTENSIONS', {'.pdf', '.png', '.jpg', '.jpeg'})
    if ext not in allowed:
        raise ValidationError(f'Unsupported file type "{ext}". Allowed: {", ".join(sorted(allowed))}.')
    max_mb = getattr(settings, 'MAX_VERIFICATION_UPLOAD_MB', 5)
    if value.size > max_mb * 1024 * 1024:
        raise ValidationError(f'File exceeds maximum allowed size of {max_mb} MB.')


class BloodBank(models.Model):
    """Licensed blood bank organization with verification workflow, camps, and inventory tracking."""

    class VerificationStatus(models.TextChoices):
        PENDING = 'PENDING', 'Pending Approval'
        VERIFIED = 'VERIFIED', 'Verified'
        REJECTED = 'REJECTED', 'Rejected'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='blood_bank_profile',
    )
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='submitted_blood_banks',
    )
    name = models.CharField(max_length=200, db_index=True)
    registration_number = models.CharField(max_length=100, unique=True)
    license_authority = models.CharField(max_length=150, blank=True)
    logo_url = models.URLField(blank=True)

    state = models.CharField(max_length=100, default=DEFAULT_STATE, db_index=True)
    district = models.CharField(max_length=100, db_index=True)
    city = models.CharField(max_length=100, db_index=True)
    locality = models.CharField(max_length=150, blank=True)
    address = models.TextField()
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    contact_phone = models.CharField(max_length=30)
    contact_email = models.EmailField(blank=True)
    working_hours = models.CharField(max_length=120, default='Mon–Sat, 9:00 AM – 6:00 PM')
    services = models.JSONField(default=list, blank=True)
    appointment_options = models.JSONField(default=list, blank=True)
    camp_announcements = models.JSONField(default=list, blank=True)

    is_stock_verified = models.BooleanField(default=False)
    authorized_availability_summary = models.TextField(blank=True)
    stock_status_note = models.CharField(
        max_length=255,
        default='Real-time blood stock availability has not been verified. Please contact the licensed blood bank directly.',
    )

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
        related_name='verified_blood_banks',
    )
    verified_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        indexes = [
            models.Index(fields=['verification_status', 'state', 'district', 'city']),
        ]

    def save(self, *args, **kwargs):
        self.state = DEFAULT_STATE
        if self.latitude is None or self.longitude is None:
            coords = resolve_coordinates(self.district, city=self.city, locality=self.locality)
            if coords:
                self.latitude, self.longitude = coords
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.name} ({self.city}, {self.state})'


class BloodBankVerification(models.Model):
    """Verification document submission and administrator review record for a blood bank."""

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending Review'
        VERIFIED = 'VERIFIED', 'Verified'
        REJECTED = 'REJECTED', 'Rejected'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    blood_bank = models.ForeignKey(BloodBank, on_delete=models.CASCADE, related_name='verifications')
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='blood_bank_verifications',
    )
    document_type = models.CharField(max_length=100, default='NBTC / SBTC License Certificate')
    registration_reference = models.CharField(max_length=120)
    document_file = models.FileField(
        upload_to='blood_bank_verifications/%Y/%m/',
        validators=[validate_verification_document],
        null=True,
        blank=True,
    )
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)
    review_notes = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='reviewed_verifications',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.blood_bank.name} Verification ({self.status})'


class BloodInventoryItem(models.Model):
    """Blood component inventory batch managed by licensed blood bank staff (never auto-released)."""

    class ComponentType(models.TextChoices):
        WHOLE_BLOOD = 'WHOLE_BLOOD', 'Whole Blood'
        PRBC = 'PRBC', 'Packed Red Blood Cells (PRBC)'
        PLATELETS = 'PLATELETS', 'Platelet Concentrate'
        FFP = 'FFP', 'Fresh Frozen Plasma (FFP)'
        CRYOPRECIPITATE = 'CRYOPRECIPITATE', 'Cryoprecipitate'

    class StockStatus(models.TextChoices):
        AVAILABLE = 'AVAILABLE', 'Available (Staff Verified)'
        NEAR_EXPIRY = 'NEAR_EXPIRY', 'Near Expiry (<= 5 Days)'
        EXPIRED = 'EXPIRED', 'Expired'
        RESERVED = 'RESERVED', 'Reserved for Cross-Match'
        RELEASED_BY_CLINICIAN = 'RELEASED_BY_CLINICIAN', 'Released by Clinician'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    blood_bank = models.ForeignKey(BloodBank, on_delete=models.CASCADE, related_name='inventory_items')
    blood_group = models.CharField(max_length=5, choices=BLOOD_GROUP_CHOICES, db_index=True)
    component_type = models.CharField(max_length=25, choices=ComponentType.choices, db_index=True)
    units_available = models.PositiveSmallIntegerField(default=1)
    bag_batch_code = models.CharField(max_length=60)
    collected_date = models.DateField()
    expiry_date = models.DateField(db_index=True)
    status = models.CharField(
        max_length=30,
        choices=StockStatus.choices,
        default=StockStatus.AVAILABLE,
        db_index=True,
    )
    verified_by_staff = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['expiry_date', '-created_at']
        indexes = [
            models.Index(fields=['blood_bank', 'blood_group', 'component_type', 'status']),
            models.Index(fields=['blood_bank', 'expiry_date']),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(units_available__gte=0) & models.Q(units_available__lte=500),
                name='valid_inventory_units_range',
            )
        ]

    def sync_expiry_status(self, save_if_changed=True):
        """Update stock status based on expiry date without overriding reserved/released states."""
        if self.status in (self.StockStatus.RESERVED, self.StockStatus.RELEASED_BY_CLINICIAN):
            return self.status
        today = timezone.localdate()
        new_status = self.status
        if self.expiry_date < today:
            new_status = self.StockStatus.EXPIRED
        elif self.expiry_date <= today + timedelta(days=5):
            new_status = self.StockStatus.NEAR_EXPIRY
        else:
            new_status = self.StockStatus.AVAILABLE
        if new_status != self.status:
            self.status = new_status
            if save_if_changed:
                self.save(update_fields=['status', 'updated_at'])
        return self.status

    def __str__(self):
        return f'{self.blood_bank.name}: {self.blood_group} {self.component_type} ({self.units_available}u)'


class BloodDonationCamp(models.Model):
    """Voluntary blood donation camp organized by a verified blood bank."""

    class Status(models.TextChoices):
        UPCOMING = 'UPCOMING', 'Upcoming'
        ONGOING = 'ONGOING', 'Ongoing'
        COMPLETED = 'COMPLETED', 'Completed'
        CANCELLED = 'CANCELLED', 'Cancelled'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    blood_bank = models.ForeignKey(BloodBank, on_delete=models.CASCADE, related_name='donation_camps')
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    state = models.CharField(max_length=100, default=DEFAULT_STATE, db_index=True)
    district = models.CharField(max_length=100, db_index=True)
    city = models.CharField(max_length=100, db_index=True)
    locality = models.CharField(max_length=150, blank=True)
    venue = models.TextField()
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    camp_date = models.DateField(db_index=True)
    start_time = models.TimeField()
    end_time = models.TimeField()
    capacity = models.PositiveIntegerField(default=50)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.UPCOMING, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['camp_date', 'start_time']
        indexes = [
            models.Index(fields=['status', 'camp_date', 'city']),
        ]

    def save(self, *args, **kwargs):
        self.state = DEFAULT_STATE
        if self.latitude is None or self.longitude is None:
            coords = resolve_coordinates(self.district, city=self.city, locality=self.locality)
            if coords:
                self.latitude, self.longitude = coords
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.title} ({self.city} on {self.camp_date})'


class CampRegistration(models.Model):
    """Voluntary donor registration for a blood donation camp with QR check-in token."""

    class Status(models.TextChoices):
        REGISTERED = 'REGISTERED', 'Registered'
        ATTENDED = 'ATTENDED', 'Attended'
        CANCELLED = 'CANCELLED', 'Cancelled'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    camp = models.ForeignKey(BloodDonationCamp, on_delete=models.CASCADE, related_name='registrations')
    donor = models.ForeignKey('donors.DonorProfile', on_delete=models.CASCADE, related_name='camp_registrations')
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.REGISTERED, db_index=True)
    checkin_token = models.UUIDField(default=uuid.uuid4, unique=True, db_index=True)
    checked_in_at = models.DateTimeField(null=True, blank=True)
    registered_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-registered_at']
        constraints = [
            models.UniqueConstraint(fields=['camp', 'donor'], name='unique_donor_camp_registration'),
        ]

    def __str__(self):
        return f'{self.donor.anonymized_display_name} -> {self.camp.title} ({self.status})'
