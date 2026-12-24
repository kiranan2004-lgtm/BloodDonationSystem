from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.utils import timezone

from donors.models import DonationRecord
from notifications.models import Notification
from notifications.services import create_and_push_notification
from .models import Conversation, DonationAppointment, DonationInvitation, Message


def can_access_conversation(user, conversation: Conversation) -> bool:
    """Strict server-side participant authorization check."""
    if not user or not user.is_authenticated or user.is_suspended:
        return False
    if user.role == 'ADMIN':
        return True
    if user.role == 'BLOOD_BANK' and conversation.blood_bank.owner_id == user.id:
        return True
    if user.role == 'DONOR' and conversation.donor and conversation.donor.user_id == user.id:
        return True
    if user.role == 'REQUESTER' and conversation.requester_id == user.id:
        return True
    return False


@transaction.atomic
def send_donation_invitation(blood_bank, donor, message, blood_request=None):
    if blood_bank.verification_status != 'VERIFIED':
        raise ValueError('Only verified blood banks can send donation invitations.')
    if not donor.consent_to_requests or donor.user.is_suspended or not donor.user.is_active:
        raise ValueError('This donor has not consented to receiving blood bank invitations.')

    active_qs = DonationInvitation.objects.filter(
        blood_bank=blood_bank,
        donor=donor,
        status__in=[DonationInvitation.Status.INVITATION_SENT, DonationInvitation.Status.ACCEPTED],
    )
    if blood_request:
        active_qs = active_qs.filter(blood_request=blood_request)
    if active_qs.exists():
        raise ValueError('An active donation invitation for this donor already exists.')

    invitation = DonationInvitation.objects.create(
        blood_bank=blood_bank,
        donor=donor,
        blood_request=blood_request,
        message=message,
        status=DonationInvitation.Status.INVITATION_SENT,
    )
    create_and_push_notification(
        recipient=donor.user,
        notification_type=Notification.NotificationType.NEW_DONATION_INVITATION,
        title=f'Donation Invitation from {blood_bank.name}',
        message=(
            f'{blood_bank.name} ({blood_bank.city}) invited you to coordinate a voluntary donation. '
            f'Please accept or decline in Blood Bank Connections. Medical eligibility is screened on site.'
        ),
        related_request=blood_request,
    )
    return invitation


@transaction.atomic
def respond_to_invitation(invitation: DonationInvitation, donor, decision: str):
    if invitation.donor_id != donor.id:
        raise ValueError('You are not authorized to respond to this invitation.')
    if invitation.status != DonationInvitation.Status.INVITATION_SENT:
        raise ValueError('This invitation has already been responded to.')

    invitation.status = (
        DonationInvitation.Status.ACCEPTED
        if decision == 'ACCEPT'
        else DonationInvitation.Status.DECLINED
    )
    invitation.responded_at = timezone.now()
    invitation.save(update_fields=['status', 'responded_at', 'updated_at'])

    if invitation.blood_bank.owner:
        create_and_push_notification(
            recipient=invitation.blood_bank.owner,
            notification_type=Notification.NotificationType.INVITATION_RESPONSE,
            title=f'Invitation {invitation.get_status_display()} by {donor.anonymized_display_name}',
            message=f'Donor {donor.anonymized_display_name} ({donor.blood_group}) {invitation.get_status_display().lower()} your invitation.',
            related_request=invitation.blood_request,
        )
    return invitation


@transaction.atomic
def send_chat_message(conversation: Conversation, sender, body: str):
    if not can_access_conversation(sender, conversation):
        raise PermissionError('You are not authorized to send messages in this conversation.')

    msg = Message.objects.create(
        conversation=conversation,
        sender=sender,
        body=body.strip(),
    )
    conversation.updated_at = timezone.now()
    conversation.save(update_fields=['updated_at'])

    recipient = None
    if sender.id == conversation.blood_bank.owner_id:
        recipient = conversation.donor.user if conversation.donor else conversation.requester
    else:
        recipient = conversation.blood_bank.owner

    sender_label = (
        conversation.blood_bank.name
        if sender.id == conversation.blood_bank.owner_id
        else (conversation.donor.anonymized_display_name if conversation.donor else sender.full_name)
    )

    channel_layer = get_channel_layer()
    if channel_layer is not None:
        try:
            async_to_sync(channel_layer.group_send)(
                f'chat_{conversation.id}',
                {
                    'type': 'chat_message',
                    'payload': {
                        'id': str(msg.id),
                        'conversation': str(conversation.id),
                        'sender_id': str(sender.id),
                        'sender_name': sender_label,
                        'sender_role': sender.role,
                        'body': msg.body,
                        'is_read': msg.is_read,
                        'created_at': msg.created_at.isoformat(),
                    },
                },
            )
        except Exception:
            pass

    if recipient:
        create_and_push_notification(
            recipient=recipient,
            notification_type=Notification.NotificationType.NEW_MESSAGE,
            title=f'New Message from {sender_label}',
            message=msg.body[:140],
            related_request=conversation.blood_request,
        )
    return msg


@transaction.atomic
def update_appointment_status(appointment: DonationAppointment, actor, action: str, data: dict):
    """Transition appointment workflow (CONFIRM, DECLINE, RESCHEDULE, CANCEL, COMPLETE) with role checks."""
    is_bb = actor.role == 'BLOOD_BANK' and appointment.blood_bank.owner_id == actor.id
    is_donor = actor.role == 'DONOR' and appointment.donor.user_id == actor.id
    if not (is_bb or is_donor or actor.role == 'ADMIN'):
        raise PermissionError('Not authorized to modify this appointment.')

    if appointment.status in (DonationAppointment.Status.COMPLETED, DonationAppointment.Status.CANCELLED):
        raise ValueError(f'Appointment is already {appointment.get_status_display()}.')

    other_user = appointment.donor.user if is_bb else appointment.blood_bank.owner

    if action == 'CONFIRM':
        appointment.status = DonationAppointment.Status.CONFIRMED
        appointment.confirmed_datetime = data.get('confirmed_datetime') or appointment.proposed_datetime
        notif_type = Notification.NotificationType.APPOINTMENT_CONFIRMED
        notif_title = f'Appointment Confirmed — {appointment.blood_bank.name}'
    elif action == 'DECLINE':
        appointment.status = DonationAppointment.Status.DECLINED
        if data.get('outcome_notes'):
            appointment.outcome_notes = data['outcome_notes']
        notif_type = Notification.NotificationType.APPOINTMENT_DECLINED
        notif_title = f'Appointment Declined — {appointment.blood_bank.name}'
    elif action == 'RESCHEDULE':
        new_dt = data.get('proposed_datetime')
        if not new_dt:
            raise ValueError('proposed_datetime is required when rescheduling.')
        appointment.proposed_datetime = new_dt
        appointment.confirmed_datetime = None
        appointment.status = DonationAppointment.Status.RESCHEDULED
        if data.get('slot_notes'):
            appointment.slot_notes = data['slot_notes']
        notif_type = Notification.NotificationType.APPOINTMENT_RESCHEDULED
        notif_title = f'Appointment Rescheduled — {appointment.blood_bank.name}'
    elif action == 'CANCEL':
        appointment.status = DonationAppointment.Status.CANCELLED
        if data.get('outcome_notes'):
            appointment.outcome_notes = data['outcome_notes']
        notif_type = Notification.NotificationType.APPOINTMENT_CANCELLED
        notif_title = f'Appointment Cancelled — {appointment.blood_bank.name}'
    elif action == 'COMPLETE':
        if not is_bb and actor.role != 'ADMIN':
            raise PermissionError('Only qualified blood bank staff can record completed appointments.')
        appointment.status = DonationAppointment.Status.COMPLETED
        appointment.screening_completed_by_staff = bool(data.get('screening_completed_by_staff', True))
        appointment.outcome_notes = data.get('outcome_notes', 'Screening and donation outcome recorded by blood bank staff.')
        notif_type = Notification.NotificationType.APPOINTMENT_COMPLETED
        notif_title = f'Donation Appointment Completed — {appointment.blood_bank.name}'

        if data.get('record_donation'):
            DonationRecord.objects.create(
                donor=appointment.donor,
                blood_bank_name=appointment.blood_bank.name,
                city=appointment.blood_bank.city,
                donation_date=(appointment.confirmed_datetime or appointment.proposed_datetime).date(),
                units_donated=int(data.get('units_donated', 1)),
                notes=appointment.outcome_notes,
            )
            appointment.donor.last_donation_date = (appointment.confirmed_datetime or appointment.proposed_datetime).date()
            appointment.donor.save(update_fields=['last_donation_date', 'updated_at'])
    else:
        raise ValueError('Invalid appointment action.')

    appointment.save()

    if other_user:
        create_and_push_notification(
            recipient=other_user,
            notification_type=notif_type,
            title=notif_title,
            message=f'Appointment status is now {appointment.get_status_display()} for {appointment.proposed_datetime.strftime("%d %b %Y %H:%M")}.',
        )
    return appointment


@transaction.atomic
def qr_checkin_appointment(blood_bank, staff_user, checkin_token: str) -> DonationAppointment:
    """Verify QR check-in token for a blood bank appointment and mark arrival timestamp."""
    appt = DonationAppointment.objects.select_related('blood_bank', 'donor__user').filter(
        checkin_token=checkin_token,
        blood_bank=blood_bank,
    ).first()
    if not appt:
        raise ValueError('Invalid or unauthorized appointment QR check-in token.')
    if appt.status in (
        DonationAppointment.Status.CANCELLED,
        DonationAppointment.Status.DECLINED,
        DonationAppointment.Status.COMPLETED,
    ):
        raise ValueError(f'Cannot check in an appointment with status "{appt.get_status_display()}".')

    appt.checked_in_at = timezone.now()
    appt.checked_in_by = staff_user
    if appt.status in (DonationAppointment.Status.PROPOSED, DonationAppointment.Status.RESCHEDULED):
        appt.status = DonationAppointment.Status.CONFIRMED
        appt.confirmed_datetime = appt.confirmed_datetime or appt.proposed_datetime
    appt.save()

    create_and_push_notification(
        recipient=appt.donor.user,
        notification_type=Notification.NotificationType.APPOINTMENT_CONFIRMED,
        title=f'QR Check-In Confirmed — {blood_bank.name}',
        message='You are checked in for your voluntary donation appointment. Qualified staff will guide you through on-site screening.',
    )
    return appt
