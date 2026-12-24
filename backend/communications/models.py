import uuid
from django.conf import settings
from django.db import models


class DonationInvitation(models.Model):
    """Invitation sent by a verified blood bank to an opted-in voluntary donor."""

    class Status(models.TextChoices):
        INVITATION_SENT = 'INVITATION_SENT', 'Invitation Sent'
        ACCEPTED = 'ACCEPTED', 'Accepted'
        DECLINED = 'DECLINED', 'Declined'
        EXPIRED = 'EXPIRED', 'Expired'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    blood_bank = models.ForeignKey(
        'blood_banks.BloodBank',
        on_delete=models.CASCADE,
        related_name='invitations',
    )
    donor = models.ForeignKey(
        'donors.DonorProfile',
        on_delete=models.CASCADE,
        related_name='invitations',
    )
    blood_request = models.ForeignKey(
        'requests_app.BloodRequest',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='invitations',
    )
    message = models.TextField()
    status = models.CharField(
        max_length=25,
        choices=Status.choices,
        default=Status.INVITATION_SENT,
        db_index=True,
    )
    responded_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['blood_bank', 'donor', 'status']),
            models.Index(fields=['donor', 'status']),
        ]

    def __str__(self):
        return f'Invitation({self.blood_bank.name} -> {self.donor.anonymized_display_name}: {self.status})'


class DonationAppointment(models.Model):
    """Coordinated donation appointment between a consenting donor and a verified blood bank with QR check-in."""

    class Status(models.TextChoices):
        PROPOSED = 'PROPOSED', 'Proposed'
        CONFIRMED = 'CONFIRMED', 'Confirmed'
        DECLINED = 'DECLINED', 'Declined'
        RESCHEDULED = 'RESCHEDULED', 'Rescheduled'
        COMPLETED = 'COMPLETED', 'Completed'
        CANCELLED = 'CANCELLED', 'Cancelled'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    blood_bank = models.ForeignKey(
        'blood_banks.BloodBank',
        on_delete=models.CASCADE,
        related_name='appointments',
    )
    donor = models.ForeignKey(
        'donors.DonorProfile',
        on_delete=models.CASCADE,
        related_name='appointments',
    )
    invitation = models.ForeignKey(
        DonationInvitation,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='appointments',
    )
    proposed_datetime = models.DateTimeField(db_index=True)
    confirmed_datetime = models.DateTimeField(null=True, blank=True)
    slot_notes = models.TextField(blank=True)
    outcome_notes = models.TextField(blank=True)
    screening_completed_by_staff = models.BooleanField(default=False)

    # QR Check-In & Automated Reminders
    checkin_token = models.UUIDField(default=uuid.uuid4, null=True, unique=True, db_index=True)
    checked_in_at = models.DateTimeField(null=True, blank=True)
    checked_in_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='checked_in_appointments',
    )
    reminder_sent_at = models.DateTimeField(null=True, blank=True)

    status = models.CharField(
        max_length=25,
        choices=Status.choices,
        default=Status.PROPOSED,
        db_index=True,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.SET_NULL,
        related_name='created_appointments',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-proposed_datetime']
        indexes = [
            models.Index(fields=['blood_bank', 'status']),
            models.Index(fields=['donor', 'status']),
        ]

    def __str__(self):
        return f'Appointment({self.donor.anonymized_display_name} @ {self.blood_bank.name}: {self.status})'


class Conversation(models.Model):
    """Authorized private conversation between a verified blood bank and a donor or requester."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    blood_bank = models.ForeignKey(
        'blood_banks.BloodBank',
        on_delete=models.CASCADE,
        related_name='conversations',
    )
    donor = models.ForeignKey(
        'donors.DonorProfile',
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='conversations',
    )
    requester = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='requester_conversations',
    )
    blood_request = models.ForeignKey(
        'requests_app.BloodRequest',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='conversations',
    )
    subject = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        ordering = ['-updated_at']
        indexes = [
            models.Index(fields=['blood_bank', '-updated_at']),
            models.Index(fields=['donor', '-updated_at']),
            models.Index(fields=['requester', '-updated_at']),
        ]

    def __str__(self):
        partner = self.donor.anonymized_display_name if self.donor else (self.requester.full_name if self.requester else 'Partner')
        return f'Conversation({self.blood_bank.name} <-> {partner})'


class Message(models.Model):
    """Individual message within an authorized Conversation."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name='messages',
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='sent_messages',
    )
    body = models.TextField()
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['created_at']
        indexes = [
            models.Index(fields=['conversation', 'created_at']),
            models.Index(fields=['conversation', 'is_read']),
        ]

    def __str__(self):
        return f'Message({self.sender_id} @ {self.conversation_id})'
