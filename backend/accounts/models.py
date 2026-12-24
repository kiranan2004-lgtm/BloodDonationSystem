import uuid
from datetime import timedelta
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone


class UserManager(BaseUserManager):
    """Custom manager using email as the unique login identifier."""

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError('Email address is required.')
        email = self.normalize_email(email).lower()
        extra_fields.setdefault('role', User.Role.REQUESTER)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('role', User.Role.ADMIN)
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_active', True)
        return self.create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """Core user model supporting Donor, Requester, Blood Bank, and Administrator roles."""

    class Role(models.TextChoices):
        REQUESTER = 'REQUESTER', 'Requester'
        DONOR = 'DONOR', 'Donor'
        BLOOD_BANK = 'BLOOD_BANK', 'Blood Bank'
        ADMIN = 'ADMIN', 'Administrator'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True, db_index=True)
    full_name = models.CharField(max_length=150)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.REQUESTER,
        db_index=True,
    )
    phone = models.CharField(max_length=20, blank=True)
    state = models.CharField(max_length=100, default='Karnataka', blank=True, db_index=True)
    district = models.CharField(max_length=100, blank=True, db_index=True)
    city = models.CharField(max_length=100, blank=True, db_index=True)
    locality = models.CharField(max_length=150, blank=True)

    is_active = models.BooleanField(default=True)
    is_suspended = models.BooleanField(default=False, db_index=True)
    suspension_reason = models.TextField(blank=True)
    is_staff = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['full_name']

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['role', 'is_suspended']),
            models.Index(fields=['state', 'city']),
        ]

    def __str__(self):
        return f'{self.full_name} ({self.email} - {self.role})'


class RequesterProfile(models.Model):
    """Profile metadata for patients or family members requesting blood."""

    class ContactPreference(models.TextChoices):
        IN_APP = 'IN_APP', 'In-App Messaging'
        HOSPITAL_DESK = 'HOSPITAL_DESK', 'Hospital Blood Bank Desk'
        EMAIL = 'EMAIL', 'Email (Approved Channels)'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='requester_profile')
    preferred_contact_method = models.CharField(
        max_length=25,
        choices=ContactPreference.choices,
        default=ContactPreference.IN_APP,
    )
    relationship_to_patient = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'RequesterProfile({self.user.email})'


class PasswordResetToken(models.Model):
    """Single-use password reset token with expiration."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='password_reset_tokens')
    token = models.UUIDField(default=uuid.uuid4, unique=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    def save(self, *args, **kwargs):
        if not self.expires_at:
            self.expires_at = timezone.now() + timedelta(hours=1)
        super().save(*args, **kwargs)

    @property
    def is_valid(self):
        return self.used_at is None and timezone.now() < self.expires_at

    def __str__(self):
        return f'ResetToken({self.user.email})'
