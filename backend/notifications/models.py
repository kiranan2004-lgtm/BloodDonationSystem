import uuid
from django.conf import settings
from django.db import models


class Notification(models.Model):
    """In-app notifications persisted in database and broadcast over Django Channels."""

    class NotificationType(models.TextChoices):
        NEW_MATCHING_REQUEST = 'NEW_MATCHING_REQUEST', 'New Matching Blood Request'
        DONOR_ACCEPTED = 'DONOR_ACCEPTED', 'Donor Accepted Request'
        DONOR_DECLINED = 'DONOR_DECLINED', 'Donor Declined Request'
        BLOOD_BANK_RESPONDED = 'BLOOD_BANK_RESPONDED', 'Blood Bank Responded'
        NEW_DONATION_INVITATION = 'NEW_DONATION_INVITATION', 'New Donation Invitation'
        INVITATION_RESPONSE = 'INVITATION_RESPONSE', 'Invitation Response Received'
        NEW_MESSAGE = 'NEW_MESSAGE', 'New Message'
        APPOINTMENT_PROPOSED = 'APPOINTMENT_PROPOSED', 'Appointment Proposed'
        APPOINTMENT_CONFIRMED = 'APPOINTMENT_CONFIRMED', 'Appointment Confirmed'
        APPOINTMENT_DECLINED = 'APPOINTMENT_DECLINED', 'Appointment Declined'
        APPOINTMENT_RESCHEDULED = 'APPOINTMENT_RESCHEDULED', 'Appointment Rescheduled'
        APPOINTMENT_CANCELLED = 'APPOINTMENT_CANCELLED', 'Appointment Cancelled'
        APPOINTMENT_COMPLETED = 'APPOINTMENT_COMPLETED', 'Appointment Completed'
        APPOINTMENT_REMINDER = 'APPOINTMENT_REMINDER', 'Appointment Reminder'
        DONATION_INTERVAL_REMINDER = 'DONATION_INTERVAL_REMINDER', 'Donation Interval Reminder'
        INVENTORY_EXPIRY_ALERT = 'INVENTORY_EXPIRY_ALERT', 'Blood Component Expiry Alert'
        CAMP_REMINDER = 'CAMP_REMINDER', 'Donation Camp Update'
        REQUEST_CANCELLED = 'REQUEST_CANCELLED', 'Request Cancelled'
        REQUEST_FULFILLED = 'REQUEST_FULFILLED', 'Request Fulfilled'
        REQUEST_EXPIRED = 'REQUEST_EXPIRED', 'Request Expired'
        VERIFICATION_CHANGED = 'VERIFICATION_CHANGED', 'Account Verification Changed'
        SYSTEM_ALERT = 'SYSTEM_ALERT', 'System Alert'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    notification_type = models.CharField(
        max_length=40,
        choices=NotificationType.choices,
        db_index=True,
    )
    title = models.CharField(max_length=200)
    message = models.TextField()
    related_request = models.ForeignKey(
        'requests_app.BloodRequest',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='notifications',
    )
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['recipient', 'is_read', '-created_at']),
        ]

    def __str__(self):
        return f'{self.recipient.email}: {self.title}'
