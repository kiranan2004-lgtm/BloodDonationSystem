"""Automated request expiry, inventory expiry alerts, appointment reminders, and donor interval reminders."""
from datetime import timedelta
from django.db import transaction
from django.utils import timezone

from blood_banks.models import BloodInventoryItem
from communications.models import DonationAppointment
from donors.models import DonorProfile
from notifications.models import Notification
from notifications.services import create_and_push_notification
from requests_app.services import expire_stale_requests


@transaction.atomic
def run_automated_reminders_and_expiry():
    """Run all automated LifeLink maintenance tasks and return summary counts."""
    now = timezone.now()
    today = timezone.localdate()

    # 1. Expire stale blood requests and notify requesters
    expired_requests = expire_stale_requests()

    # 2. Sync blood inventory expiry statuses & notify Blood Bank owners (deduplicated per day)
    inventory_alerts_sent = 0
    for item in BloodInventoryItem.objects.select_related('blood_bank__owner').all():
        new_status = item.sync_expiry_status()
        if (
            new_status in (BloodInventoryItem.StockStatus.NEAR_EXPIRY, BloodInventoryItem.StockStatus.EXPIRED)
            and item.blood_bank.owner
        ):
            already_sent_today = Notification.objects.filter(
                recipient=item.blood_bank.owner,
                notification_type=Notification.NotificationType.INVENTORY_EXPIRY_ALERT,
                created_at__date=today,
                message__contains=item.bag_batch_code,
            ).exists()
            if not already_sent_today:
                create_and_push_notification(
                    recipient=item.blood_bank.owner,
                    notification_type=Notification.NotificationType.INVENTORY_EXPIRY_ALERT,
                    title=f'Inventory Alert: {item.blood_group} {item.get_component_type_display()}',
                    message=(
                        f'Batch {item.bag_batch_code} ({item.units_available} unit(s)) status is '
                        f'{item.get_status_display()} (expiry: {item.expiry_date}). Follow licensed blood bank SOP.'
                    ),
                )
                inventory_alerts_sent += 1

    # 3. Upcoming appointment reminders (within next 24 hours, deduplicated via reminder_sent_at)
    upcoming_window = now + timedelta(hours=24)
    due_appointments = DonationAppointment.objects.select_related('blood_bank', 'donor__user').filter(
        status__in=[DonationAppointment.Status.PROPOSED, DonationAppointment.Status.CONFIRMED, DonationAppointment.Status.RESCHEDULED],
        proposed_datetime__gte=now,
        proposed_datetime__lte=upcoming_window,
        reminder_sent_at__isnull=True,
    )
    appointment_reminders_sent = 0
    for appt in due_appointments:
        create_and_push_notification(
            recipient=appt.donor.user,
            notification_type=Notification.NotificationType.APPOINTMENT_REMINDER,
            title=f'Appointment Reminder — {appt.blood_bank.name}',
            message=(
                f'Reminder: Your voluntary donation appointment at {appt.blood_bank.name} is scheduled for '
                f'{appt.proposed_datetime.strftime("%d %b %Y, %I:%M %p")}. Carry your QR check-in token.'
            ),
        )
        appt.reminder_sent_at = now
        appt.save(update_fields=['reminder_sent_at', 'updated_at'])
        appointment_reminders_sent += 1

    # 4. 90-day voluntary donation interval reminders (informational only; deduplicated per 30 days)
    cutoff_date = today - timedelta(days=90)
    recent_cutoff = now - timedelta(days=30)
    eligible_window_donors = DonorProfile.objects.select_related('user').filter(
        consent_to_requests=True,
        notifications_enabled=True,
        user__is_active=True,
        user__is_suspended=False,
        last_donation_date__lte=cutoff_date,
    )
    interval_reminders_sent = 0
    for donor in eligible_window_donors:
        already_reminded = Notification.objects.filter(
            recipient=donor.user,
            notification_type=Notification.NotificationType.DONATION_INTERVAL_REMINDER,
            created_at__gte=recent_cutoff,
        ).exists()
        if not already_reminded:
            create_and_push_notification(
                recipient=donor.user,
                notification_type=Notification.NotificationType.DONATION_INTERVAL_REMINDER,
                title='90-Day Voluntary Donation Interval Milestone',
                message=(
                    f'It has been 90+ days since your last logged donation ({donor.last_donation_date}). '
                    'If you wish to donate voluntarily, licensed blood bank staff will conduct clinical screening on site.'
                ),
            )
            interval_reminders_sent += 1

    return {
        'expired_requests': expired_requests,
        'inventory_alerts_sent': inventory_alerts_sent,
        'appointment_reminders_sent': appointment_reminders_sent,
        'interval_reminders_sent': interval_reminders_sent,
    }
