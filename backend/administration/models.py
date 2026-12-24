import uuid
from django.conf import settings
from django.db import models


class Report(models.Model):
    """Abuse or suspicious activity report filed by users and triaged by administrators."""

    class Reason(models.TextChoices):
        SPAM = 'SPAM', 'Spam or Automated Activity'
        FAKE_REQUEST = 'FAKE_REQUEST', 'Suspected Fake Request'
        HARASSMENT = 'HARASSMENT', 'Harassment or Misconduct'
        INAPPROPRIATE_SOLICITATION = 'INAPPROPRIATE_SOLICITATION', 'Payment / Commercial Solicitation'
        DUPLICATE = 'DUPLICATE', 'Duplicate Request'
        OTHER = 'OTHER', 'Other'

    class Status(models.TextChoices):
        OPEN = 'OPEN', 'Open'
        UNDER_REVIEW = 'UNDER_REVIEW', 'Under Review'
        RESOLVED = 'RESOLVED', 'Resolved'
        DISMISSED = 'DISMISSED', 'Dismissed'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='reports_filed',
    )
    reported_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='reports_against',
    )
    reported_request = models.ForeignKey(
        'requests_app.BloodRequest',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='reports',
    )
    reason = models.CharField(max_length=40, choices=Reason.choices)
    details = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
        db_index=True,
    )
    resolution_notes = models.TextField(blank=True)
    handled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='handled_reports',
    )
    handled_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'Report({self.reason} - {self.status})'


class AuditLog(models.Model):
    """Immutable audit trail for administrator moderation and verification actions."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.SET_NULL,
        related_name='audit_logs',
    )
    action = models.CharField(max_length=100, db_index=True)
    target_type = models.CharField(max_length=60)
    target_id = models.CharField(max_length=64)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.action} on {self.target_type}:{self.target_id}'
