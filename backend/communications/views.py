from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsBloodBank, IsDonor, IsNotSuspended
from blood_banks.models import BloodBank
from donors.models import DonorProfile
from notifications.models import Notification
from notifications.services import create_and_push_notification
from requests_app.models import BloodRequest
from .models import Conversation, DonationAppointment, DonationInvitation
from .serializers import (
    ConversationSerializer,
    DonationAppointmentSerializer,
    DonationInvitationSerializer,
    MessageSerializer,
)
from .services import (
    can_access_conversation,
    qr_checkin_appointment,
    respond_to_invitation,
    send_chat_message,
    send_donation_invitation,
    update_appointment_status,
)


class InvitationListCreateView(APIView):
    permission_classes = [IsNotSuspended]

    def get(self, request):
        user = request.user
        qs = DonationInvitation.objects.select_related('blood_bank', 'donor__user', 'blood_request')
        if user.role == 'DONOR':
            qs = qs.filter(donor=user.donor_profile)
        elif user.role == 'BLOOD_BANK':
            bb = getattr(user, 'blood_bank_profile', None)
            qs = qs.filter(blood_bank=bb) if bb else qs.none()
        elif user.role != 'ADMIN':
            return Response({'detail': 'Not authorized.'}, status=status.HTTP_403_FORBIDDEN)
        return Response({'results': DonationInvitationSerializer(qs, many=True).data})

    def post(self, request):
        if request.user.role != 'BLOOD_BANK':
            return Response({'detail': 'Only Blood Bank accounts can send invitations.'}, status=status.HTTP_403_FORBIDDEN)
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'detail': 'Blood bank profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        donor_id = request.data.get('donor')
        message = (request.data.get('message') or '').strip()
        blood_request_id = request.data.get('blood_request')
        if not donor_id or not message:
            return Response({'detail': 'donor and message are required.'}, status=status.HTTP_400_BAD_REQUEST)

        donor = DonorProfile.objects.select_related('user').filter(id=donor_id).first()
        if not donor:
            return Response({'detail': 'Donor not found.'}, status=status.HTTP_404_NOT_FOUND)

        blood_request = BloodRequest.objects.filter(id=blood_request_id).first() if blood_request_id else None
        try:
            inv = send_donation_invitation(bb, donor, message, blood_request=blood_request)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(DonationInvitationSerializer(inv).data, status=status.HTTP_201_CREATED)


class InvitationRespondView(APIView):
    permission_classes = [IsDonor]

    def post(self, request, pk):
        inv = DonationInvitation.objects.select_related('blood_bank__owner', 'donor__user', 'blood_request').filter(id=pk).first()
        if not inv:
            return Response({'detail': 'Invitation not found.'}, status=status.HTTP_404_NOT_FOUND)
        decision = (request.data.get('decision') or '').strip().upper()
        if decision not in ('ACCEPT', 'DECLINE'):
            return Response({'detail': 'decision must be ACCEPT or DECLINE.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            updated = respond_to_invitation(inv, request.user.donor_profile, decision)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(DonationInvitationSerializer(updated).data)


class AppointmentListCreateView(APIView):
    permission_classes = [IsNotSuspended]

    def get(self, request):
        user = request.user
        qs = DonationAppointment.objects.select_related('blood_bank', 'donor__user', 'invitation')
        if user.role == 'DONOR':
            qs = qs.filter(donor=user.donor_profile)
        elif user.role == 'BLOOD_BANK':
            bb = getattr(user, 'blood_bank_profile', None)
            qs = qs.filter(blood_bank=bb) if bb else qs.none()
        elif user.role != 'ADMIN':
            return Response({'detail': 'Not authorized.'}, status=status.HTTP_403_FORBIDDEN)
        return Response({'results': DonationAppointmentSerializer(qs, many=True).data})

    def post(self, request):
        user = request.user
        proposed_datetime = request.data.get('proposed_datetime')
        slot_notes = (request.data.get('slot_notes') or '').strip()
        invitation_id = request.data.get('invitation')

        if not proposed_datetime:
            return Response({'detail': 'proposed_datetime is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if user.role == 'DONOR':
            bb_id = request.data.get('blood_bank')
            bb = BloodBank.objects.filter(id=bb_id, verification_status='VERIFIED').first()
            if not bb:
                return Response({'detail': 'Verified blood bank not found.'}, status=status.HTTP_404_NOT_FOUND)
            donor = user.donor_profile
        elif user.role == 'BLOOD_BANK':
            bb = getattr(user, 'blood_bank_profile', None)
            if not bb or bb.verification_status != 'VERIFIED':
                return Response({'detail': 'Only verified blood banks can schedule appointments.'}, status=status.HTTP_403_FORBIDDEN)
            donor_id = request.data.get('donor')
            donor = DonorProfile.objects.select_related('user').filter(id=donor_id, consent_to_requests=True).first()
            if not donor:
                return Response({'detail': 'Opted-in donor not found.'}, status=status.HTTP_404_NOT_FOUND)
        else:
            return Response({'detail': 'Only donors or verified blood banks can create appointments.'}, status=status.HTTP_403_FORBIDDEN)

        invitation = DonationInvitation.objects.filter(id=invitation_id).first() if invitation_id else None
        serializer = DonationAppointmentSerializer(data={
            'blood_bank': bb.id,
            'donor': donor.id,
            'invitation': invitation.id if invitation else None,
            'proposed_datetime': proposed_datetime,
            'slot_notes': slot_notes,
        })
        serializer.is_valid(raise_exception=True)
        appt = serializer.save(created_by=user, status=DonationAppointment.Status.PROPOSED)

        recipient = bb.owner if user.role == 'DONOR' else donor.user
        if recipient:
            create_and_push_notification(
                recipient=recipient,
                notification_type=Notification.NotificationType.APPOINTMENT_PROPOSED,
                title=f'Appointment Proposed — {bb.name}',
                message=f'A donation appointment slot was proposed for {appt.proposed_datetime.strftime("%d %b %Y %H:%M")}.',
            )
        return Response(DonationAppointmentSerializer(appt).data, status=status.HTTP_201_CREATED)


class AppointmentUpdateView(APIView):
    permission_classes = [IsNotSuspended]

    def patch(self, request, pk):
        appt = DonationAppointment.objects.select_related('blood_bank__owner', 'donor__user').filter(id=pk).first()
        if not appt:
            return Response({'detail': 'Appointment not found.'}, status=status.HTTP_404_NOT_FOUND)
        action = (request.data.get('action') or '').strip().upper()
        try:
            updated = update_appointment_status(appt, request.user, action, request.data)
        except PermissionError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(DonationAppointmentSerializer(updated).data)


class AppointmentQRCheckInView(APIView):
    """QR-based donor appointment check-in endpoint for Blood Bank staff."""

    permission_classes = [IsBloodBank]

    def post(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'detail': 'Blood bank profile not found.'}, status=status.HTTP_404_NOT_FOUND)
        token = (request.data.get('checkin_token') or '').strip()
        if not token:
            return Response({'detail': 'checkin_token is required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            appt = qr_checkin_appointment(bb, request.user, token)
        except Exception as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(DonationAppointmentSerializer(appt).data, status=status.HTTP_200_OK)


class ConversationListCreateView(APIView):
    permission_classes = [IsNotSuspended]

    def get(self, request):
        user = request.user
        qs = Conversation.objects.select_related('blood_bank', 'donor__user', 'requester').prefetch_related('messages')
        if user.role == 'DONOR':
            qs = qs.filter(donor=user.donor_profile)
        elif user.role == 'REQUESTER':
            qs = qs.filter(requester=user)
        elif user.role == 'BLOOD_BANK':
            bb = getattr(user, 'blood_bank_profile', None)
            qs = qs.filter(blood_bank=bb) if bb else qs.none()
        elif user.role != 'ADMIN':
            return Response({'results': [], 'total_unread': 0})

        q = request.query_params.get('q', '').strip()
        if q:
            qs = qs.filter(
                Q(blood_bank__name__icontains=q)
                | Q(subject__icontains=q)
                | Q(donor__user__full_name__icontains=q)
                | Q(requester__full_name__icontains=q)
            )
        serialized = ConversationSerializer(qs, many=True, context={'request': request}).data
        total_unread = sum(c['unread_count'] for c in serialized)
        return Response({'results': serialized, 'total_unread': total_unread})

    def post(self, request):
        user = request.user
        subject = (request.data.get('subject') or '').strip()
        blood_request_id = request.data.get('blood_request')
        initial_message = (request.data.get('initial_message') or '').strip()

        blood_request = BloodRequest.objects.filter(id=blood_request_id).first() if blood_request_id else None

        if user.role == 'DONOR':
            bb_id = request.data.get('blood_bank')
            bb = BloodBank.objects.filter(id=bb_id, verification_status='VERIFIED').first()
            if not bb or not bb.owner:
                return Response({'detail': 'Verified blood bank messaging account not found.'}, status=status.HTTP_404_NOT_FOUND)
            conv, _ = Conversation.objects.get_or_create(
                blood_bank=bb,
                donor=user.donor_profile,
                requester=None,
                defaults={'subject': subject or f'Donor Inquiry — {bb.name}', 'blood_request': blood_request},
            )
        elif user.role == 'REQUESTER':
            bb_id = request.data.get('blood_bank')
            bb = BloodBank.objects.filter(id=bb_id, verification_status='VERIFIED').first()
            if not bb or not bb.owner:
                return Response({'detail': 'Verified blood bank messaging account not found.'}, status=status.HTTP_404_NOT_FOUND)
            conv, _ = Conversation.objects.get_or_create(
                blood_bank=bb,
                requester=user,
                donor=None,
                defaults={'subject': subject or f'Blood Request Inquiry — {bb.name}', 'blood_request': blood_request},
            )
        elif user.role == 'BLOOD_BANK':
            bb = getattr(user, 'blood_bank_profile', None)
            if not bb or bb.verification_status != 'VERIFIED':
                return Response({'detail': 'Only verified blood banks can initiate conversations.'}, status=status.HTTP_403_FORBIDDEN)
            donor_id = request.data.get('donor')
            requester_id = request.data.get('requester')
            if donor_id:
                donor = DonorProfile.objects.select_related('user').filter(
                    id=donor_id, consent_to_requests=True, user__is_suspended=False
                ).first()
                if not donor:
                    return Response({'detail': 'Opted-in donor not found.'}, status=status.HTTP_404_NOT_FOUND)
                conv, _ = Conversation.objects.get_or_create(
                    blood_bank=bb,
                    donor=donor,
                    requester=None,
                    defaults={'subject': subject or f'Donation Coordination — {bb.name}', 'blood_request': blood_request},
                )
            elif requester_id:
                req_user = User.objects.filter(id=requester_id, role='REQUESTER', is_suspended=False).first()
                if not req_user:
                    return Response({'detail': 'Requester not found.'}, status=status.HTTP_404_NOT_FOUND)
                conv, _ = Conversation.objects.get_or_create(
                    blood_bank=bb,
                    requester=req_user,
                    donor=None,
                    defaults={'subject': subject or f'Request Response — {bb.name}', 'blood_request': blood_request},
                )
            else:
                return Response({'detail': 'Specify donor or requester to start a conversation.'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            return Response({'detail': 'Not authorized to initiate conversations.'}, status=status.HTTP_403_FORBIDDEN)

        if initial_message:
            send_chat_message(conv, user, initial_message)

        return Response(ConversationSerializer(conv, context={'request': request}).data, status=status.HTTP_201_CREATED)


class ConversationMessagesView(APIView):
    permission_classes = [IsNotSuspended]

    def get_throttles(self):
        if self.request.method == 'POST':
            self.throttle_scope = 'sensitive'
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def get(self, request, pk):
        conv = Conversation.objects.select_related('blood_bank__owner', 'donor__user', 'requester').filter(id=pk).first()
        if not conv:
            return Response({'detail': 'Conversation not found.'}, status=status.HTTP_404_NOT_FOUND)
        if not can_access_conversation(request.user, conv):
            return Response({'detail': 'Not authorized to view this conversation.'}, status=status.HTTP_403_FORBIDDEN)

        conv.messages.filter(is_read=False).exclude(sender=request.user).update(
            is_read=True, read_at=timezone.now()
        )
        msgs = conv.messages.select_related('sender').all()
        return Response({
            'conversation': ConversationSerializer(conv, context={'request': request}).data,
            'messages': MessageSerializer(msgs, many=True).data,
        })

    def post(self, request, pk):
        conv = Conversation.objects.select_related('blood_bank__owner', 'donor__user', 'requester').filter(id=pk).first()
        if not conv:
            return Response({'detail': 'Conversation not found.'}, status=status.HTTP_404_NOT_FOUND)
        body = (request.data.get('body') or '').strip()
        if not body:
            return Response({'detail': 'Message body cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            msg = send_chat_message(conv, request.user, body)
        except PermissionError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_403_FORBIDDEN)
        return Response(MessageSerializer(msg).data, status=status.HTTP_201_CREATED)
