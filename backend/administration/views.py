from django.db.models import Count
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsNotSuspended, IsPlatformAdmin
from blood_banks.models import BloodBank, BloodBankVerification, BloodDonationCamp
from blood_banks.serializers import BloodBankSerializer, BloodBankVerificationSerializer
from communications.models import Conversation, DonationAppointment, DonationInvitation
from core.automation import run_automated_reminders_and_expiry
from donors.models import DonationRecord, DonorProfile
from notifications.models import Notification
from notifications.services import create_and_push_notification
from requests_app.models import BloodRequest, DonorResponse
from requests_app.serializers import BloodRequestSerializer
from requests_app.services import expire_stale_requests
from .models import AuditLog, Report
from .serializers import (
    AdminDonorSerializer,
    AdminReportSerializer,
    AdminUserSerializer,
    AuditLogSerializer,
    ReportCreateSerializer,
)


def log_admin_action(actor, action, target_type, target_id, details=None):
    AuditLog.objects.create(
        actor=actor,
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        details=details or {},
    )


class AdminDashboardView(APIView):
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        expire_stale_requests()

        users_by_role = dict(User.objects.values_list('role').annotate(count=Count('id')))
        requests_by_status = dict(BloodRequest.objects.values_list('status').annotate(count=Count('id')))
        requests_by_blood_group = list(
            BloodRequest.objects.values('blood_group').annotate(count=Count('id')).order_by('blood_group')
        )

        # Build rich district/city-wise analytics & reporting across requests, donors, blood banks, camps, fulfilled
        city_map = {}

        def _ensure_city(city_name, district_name='', state_name='Karnataka'):
            key = city_name or 'Unknown'
            if key not in city_map:
                city_map[key] = {
                    'city': key,
                    'district': district_name or '',
                    'state': state_name or 'Karnataka',
                    'requests': 0,
                    'fulfilled': 0,
                    'donors': 0,
                    'blood_banks': 0,
                    'camps': 0,
                }
            elif district_name and not city_map[key]['district']:
                city_map[key]['district'] = district_name
            return city_map[key]

        for row in BloodRequest.objects.values('city', 'district', 'state').annotate(requests=Count('id')):
            entry = _ensure_city(row['city'], row['district'], row['state'])
            entry['requests'] += row['requests']

        for row in BloodRequest.objects.filter(status=BloodRequest.Status.FULFILLED).values('city', 'district', 'state').annotate(c=Count('id')):
            entry = _ensure_city(row['city'], row['district'], row['state'])
            entry['fulfilled'] += row['c']

        for row in DonorProfile.objects.values('city', 'district', 'state').annotate(donors=Count('id')):
            entry = _ensure_city(row['city'], row['district'], row['state'])
            entry['donors'] += row['donors']

        for row in BloodBank.objects.filter(verification_status='VERIFIED').values('city', 'district', 'state').annotate(bb=Count('id')):
            entry = _ensure_city(row['city'], row['district'], row['state'])
            entry['blood_banks'] += row['bb']

        for row in BloodDonationCamp.objects.values('city', 'district', 'state').annotate(camps=Count('id')):
            entry = _ensure_city(row['city'], row['district'], row['state'])
            entry['camps'] += row['camps']

        city_activity = sorted(
            city_map.values(),
            key=lambda x: (x['requests'] + x['donors'] + x['blood_banks']),
            reverse=True,
        )[:15]

        return Response({
            'summary': {
                'total_users': User.objects.count(),
                'suspended_users': User.objects.filter(is_suspended=True).count(),
                'total_donors': DonorProfile.objects.count(),
                'verified_donors': DonorProfile.objects.filter(verification_status='VERIFIED').count(),
                'pending_donors': DonorProfile.objects.filter(verification_status='PENDING').count(),
                'available_donors': DonorProfile.objects.filter(is_available=True, consent_to_requests=True).count(),
                'total_requests': BloodRequest.objects.count(),
                'active_requests': BloodRequest.objects.filter(status__in=BloodRequest.ACTIVE_STATUSES).count(),
                'duplicate_flagged_requests': BloodRequest.objects.filter(duplicate_flag=True).count(),
                'total_responses': DonorResponse.objects.count(),
                'accepted_responses': DonorResponse.objects.filter(status='ACCEPTED').count(),
                'pending_blood_banks': BloodBank.objects.filter(verification_status='PENDING').count(),
                'verified_blood_banks': BloodBank.objects.filter(verification_status='VERIFIED').count(),
                'pending_verifications': BloodBankVerification.objects.filter(status='PENDING').count(),
                'completed_coordination_records': (
                    DonationAppointment.objects.filter(status='COMPLETED').count() + DonationRecord.objects.count()
                ),
                'active_conversations': Conversation.objects.count(),
                'total_invitations': DonationInvitation.objects.count(),
                'upcoming_camps': BloodDonationCamp.objects.filter(status__in=['UPCOMING', 'ONGOING']).count(),
                'open_reports': Report.objects.filter(status__in=['OPEN', 'UNDER_REVIEW']).count(),
            },
            'users_by_role': users_by_role,
            'requests_by_status': requests_by_status,
            'requests_by_blood_group': requests_by_blood_group,
            'city_activity': city_activity,
            'recent_audit_logs': AuditLogSerializer(AuditLog.objects.select_related('actor')[:20], many=True).data,
        })


class AdminRunAutomationView(APIView):
    """Trigger automated expiry, inventory alerts, and reminder jobs from the Admin console."""

    permission_classes = [IsPlatformAdmin]

    def post(self, request):
        summary = run_automated_reminders_and_expiry()
        log_admin_action(
            actor=request.user,
            action='AUTOMATION_RUN',
            target_type='System',
            target_id='automation',
            details=summary,
        )
        return Response(summary, status=status.HTTP_200_OK)


class AdminUsersListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminUserSerializer

    def get_queryset(self):
        qs = User.objects.all()
        role = self.request.query_params.get('role', '').strip()
        suspended = self.request.query_params.get('suspended', '').strip()
        if role:
            qs = qs.filter(role=role)
        if suspended in ('true', 'false'):
            qs = qs.filter(is_suspended=(suspended == 'true'))
        return qs


class AdminSuspendUserView(APIView):
    permission_classes = [IsPlatformAdmin]

    def patch(self, request, pk):
        target = User.objects.filter(id=pk).first()
        if not target:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)
        if target.id == request.user.id:
            return Response({'detail': 'You cannot suspend your own administrator account.'}, status=status.HTTP_400_BAD_REQUEST)

        suspend = bool(request.data.get('is_suspended', True))
        reason = request.data.get('suspension_reason', '').strip()
        target.is_suspended = suspend
        target.suspension_reason = reason if suspend else ''
        target.save(update_fields=['is_suspended', 'suspension_reason', 'updated_at'])

        log_admin_action(
            actor=request.user,
            action='USER_SUSPENDED' if suspend else 'USER_UNSUSPENDED',
            target_type='User',
            target_id=target.id,
            details={'email': target.email, 'reason': reason},
        )
        return Response(AdminUserSerializer(target).data)


class AdminDonorsListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminDonorSerializer

    def get_queryset(self):
        qs = DonorProfile.objects.select_related('user').all()
        v_status = self.request.query_params.get('verification_status', '').strip()
        if v_status:
            qs = qs.filter(verification_status=v_status)
        return qs


class AdminVerifyDonorView(APIView):
    permission_classes = [IsPlatformAdmin]

    def patch(self, request, pk):
        donor = DonorProfile.objects.select_related('user').filter(id=pk).first()
        if not donor:
            return Response({'detail': 'Donor profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_status = request.data.get('verification_status', '').strip().upper()
        if new_status not in ('PENDING', 'VERIFIED', 'REJECTED'):
            return Response({'detail': 'verification_status must be PENDING, VERIFIED, or REJECTED.'}, status=status.HTTP_400_BAD_REQUEST)

        notes = request.data.get('verification_notes', '').strip()
        donor.verification_status = new_status
        donor.verification_notes = notes
        donor.verified_by = request.user
        donor.verified_at = timezone.now()
        donor.save(update_fields=['verification_status', 'verification_notes', 'verified_by', 'verified_at', 'updated_at'])

        create_and_push_notification(
            recipient=donor.user,
            notification_type=Notification.NotificationType.VERIFICATION_CHANGED,
            title=f'Donor Verification Status: {donor.get_verification_status_display()}',
            message=f'Your donor account verification status is now {donor.get_verification_status_display()}. {notes}'.strip(),
        )
        log_admin_action(
            actor=request.user,
            action='DONOR_VERIFICATION_UPDATED',
            target_type='DonorProfile',
            target_id=donor.id,
            details={'status': new_status, 'notes': notes},
        )
        return Response(AdminDonorSerializer(donor).data)


class AdminBloodBanksListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = BloodBankSerializer
    queryset = BloodBank.objects.all()


class AdminBloodBankVerificationsListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = BloodBankVerificationSerializer
    queryset = BloodBankVerification.objects.select_related('blood_bank', 'submitted_by').all()


class AdminVerifyBloodBankView(APIView):
    permission_classes = [IsPlatformAdmin]

    def patch(self, request, pk):
        bank = BloodBank.objects.filter(id=pk).first()
        if not bank:
            return Response({'detail': 'Blood bank not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_status = request.data.get('verification_status', '').strip().upper()
        if new_status not in ('PENDING', 'VERIFIED', 'REJECTED'):
            return Response({'detail': 'verification_status must be PENDING, VERIFIED, or REJECTED.'}, status=status.HTTP_400_BAD_REQUEST)

        notes = request.data.get('verification_notes', '').strip()
        now = timezone.now()
        bank.verification_status = new_status
        bank.verification_notes = notes
        bank.verified_by = request.user
        bank.verified_at = now
        bank.save(update_fields=['verification_status', 'verification_notes', 'verified_by', 'verified_at', 'updated_at'])

        BloodBankVerification.objects.filter(blood_bank=bank, status='PENDING').update(
            status=new_status, review_notes=notes, reviewed_by=request.user, reviewed_at=now
        )

        notify_user = bank.owner or bank.submitted_by
        if notify_user:
            create_and_push_notification(
                recipient=notify_user,
                notification_type=Notification.NotificationType.VERIFICATION_CHANGED,
                title=f'Blood Bank Verification: {bank.name}',
                message=f'{bank.name} verification status updated to {bank.get_verification_status_display()}.',
            )

        log_admin_action(
            actor=request.user,
            action='BLOOD_BANK_VERIFICATION_UPDATED',
            target_type='BloodBank',
            target_id=bank.id,
            details={'name': bank.name, 'status': new_status, 'notes': notes},
        )
        return Response(BloodBankSerializer(bank).data)


class AdminRequestsListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = BloodRequestSerializer

    def get_queryset(self):
        expire_stale_requests()
        qs = BloodRequest.objects.select_related('requester').prefetch_related('responses__donor__user')
        if self.request.query_params.get('duplicates_only', '').lower() == 'true':
            qs = qs.filter(duplicate_flag=True)
        return qs


class AdminFlagDuplicateRequestView(APIView):
    permission_classes = [IsPlatformAdmin]

    def patch(self, request, pk):
        req = BloodRequest.objects.filter(id=pk).first()
        if not req:
            return Response({'detail': 'Blood request not found.'}, status=status.HTTP_404_NOT_FOUND)
        duplicate_flag = bool(request.data.get('duplicate_flag', True))
        req.duplicate_flag = duplicate_flag
        req.save(update_fields=['duplicate_flag', 'updated_at'])
        log_admin_action(
            actor=request.user,
            action='REQUEST_DUPLICATE_FLAG_UPDATED',
            target_type='BloodRequest',
            target_id=req.id,
            details={'duplicate_flag': duplicate_flag},
        )
        return Response(BloodRequestSerializer(req, context={'request': request}).data)


class AdminReportsListView(generics.ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = AdminReportSerializer
    queryset = Report.objects.select_related('reporter', 'reported_user').all()


class AdminReportHandleView(APIView):
    permission_classes = [IsPlatformAdmin]

    def patch(self, request, pk):
        report = Report.objects.select_related('reporter', 'reported_user').filter(id=pk).first()
        if not report:
            return Response({'detail': 'Report not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_status = request.data.get('status', '').strip().upper()
        if new_status not in ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'):
            return Response({'detail': 'Invalid report status.'}, status=status.HTTP_400_BAD_REQUEST)

        report.status = new_status
        report.resolution_notes = request.data.get('resolution_notes', report.resolution_notes)
        report.handled_by = request.user
        report.handled_at = timezone.now()
        report.save()

        log_admin_action(
            actor=request.user,
            action='REPORT_HANDLED',
            target_type='Report',
            target_id=report.id,
            details={'status': new_status, 'resolution_notes': report.resolution_notes},
        )
        return Response(AdminReportSerializer(report).data)


class ReportCreateView(generics.CreateAPIView):
    permission_classes = [IsNotSuspended]
    serializer_class = ReportCreateSerializer

    def perform_create(self, serializer):
        serializer.save(reporter=self.request.user)
