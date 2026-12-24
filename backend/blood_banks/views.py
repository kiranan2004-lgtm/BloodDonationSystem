from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.permissions import IsBloodBank, IsDonor
from administration.models import AuditLog
from communications.models import Conversation, DonationAppointment, DonationInvitation, Message
from communications.services import send_chat_message
from core.constants import normalize_karnataka_district
from core.geo import (
    filter_and_sort_by_distance,
    resolve_reference_coordinates,
    validate_coordinates_and_radius,
)
from donors.models import DonationRecord, DonorProfile
from notifications.models import Notification
from notifications.services import create_and_push_notification
from requests_app.models import BloodRequest
from requests_app.serializers import BloodRequestSerializer
from requests_app.services import expire_stale_requests
from .models import (
    BloodBank,
    BloodBankVerification,
    BloodDonationCamp,
    BloodInventoryItem,
    CampRegistration,
)
from .serializers import (
    BloodBankDonorDirectorySerializer,
    BloodBankProfileUpdateSerializer,
    BloodBankRecordDonationSerializer,
    BloodBankRegisterSerializer,
    BloodBankSerializer,
    BloodBankVerificationSerializer,
    BloodDonationCampSerializer,
    BloodInventoryItemSerializer,
    CampRegistrationSerializer,
)


class BloodBankListView(generics.ListAPIView):
    """Display verified Karnataka blood banks searchable by district, city, locality, name, and radius."""

    permission_classes = [permissions.AllowAny]
    serializer_class = BloodBankSerializer

    def _base_queryset(self, request, *, filter_by_district: bool = True):
        qs = BloodBank.objects.filter(verification_status=BloodBank.VerificationStatus.VERIFIED)
        district = request.query_params.get('district', '').strip()
        city = request.query_params.get('city', '').strip()
        locality = request.query_params.get('locality', '').strip()
        query = request.query_params.get('q', '').strip()

        if filter_by_district and district:
            canonical = normalize_karnataka_district(district)
            qs = qs.filter(district__iexact=canonical or district)
        if filter_by_district and city:
            qs = qs.filter(city__icontains=city)
        if filter_by_district and locality:
            qs = qs.filter(locality__icontains=locality)
        if query:
            qs = qs.filter(Q(name__icontains=query) | Q(city__icontains=query) | Q(locality__icontains=query))
        return qs

    def list(self, request, *args, **kwargs):
        lat, lon, radius_km = validate_coordinates_and_radius(
            request.query_params.get('latitude'),
            request.query_params.get('longitude'),
            request.query_params.get('radius'),
        )
        sort = request.query_params.get('sort', 'nearest')
        scope = request.query_params.get('scope', 'strict_district').strip().lower()
        district = request.query_params.get('district', '').strip()
        city = request.query_params.get('city', '').strip()
        locality = request.query_params.get('locality', '').strip()

        ref_coords = None
        if lat is not None and lon is not None:
            ref_coords = (lat, lon)
        elif district or city or locality:
            ref_coords = resolve_reference_coordinates(district=district, city=city, locality=locality)

        qs = self._base_queryset(request, filter_by_district=(scope == 'strict_district'))
        if ref_coords:
            items = filter_and_sort_by_distance(qs, ref_coords[0], ref_coords[1], radius_km=radius_km, sort=sort)
        else:
            items = list(qs)

        page = self.paginate_queryset(items)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            resp = self.get_paginated_response(serializer.data)
            resp.data['radius_km'] = radius_km
            resp.data['sort'] = sort
            resp.data['scope'] = scope
            resp.data['expand_radius_suggested'] = len(items) == 0 and radius_km is not None
            return resp
        return Response(self.get_serializer(items, many=True).data)


class NearbyBloodBanksView(BloodBankListView):
    """Dedicated paginated Karnataka nearest-verified-blood-bank search endpoint."""

    def list(self, request, *args, **kwargs):
        lat, lon, radius_km = validate_coordinates_and_radius(
            request.query_params.get('latitude'),
            request.query_params.get('longitude'),
            request.query_params.get('radius', '25'),
        )
        district = request.query_params.get('district', '').strip()
        city = request.query_params.get('city', '').strip()
        locality = request.query_params.get('locality', '').strip()
        sort = request.query_params.get('sort', 'nearest')
        scope = request.query_params.get('scope', 'nearby_districts').strip().lower()

        ref_coords = resolve_reference_coordinates(
            district=district, city=city, locality=locality, lat=lat, lon=lon
        )
        if ref_coords is None:
            return Response(
                {'coordinates': 'Provide valid latitude and longitude, or a valid Karnataka district/city.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        qs = self._base_queryset(request, filter_by_district=(scope == 'strict_district'))
        items = filter_and_sort_by_distance(qs, ref_coords[0], ref_coords[1], radius_km=radius_km, sort=sort)

        page = self.paginate_queryset(items)
        serializer = self.get_serializer(page if page is not None else items, many=True)
        resp = (
            self.get_paginated_response(serializer.data)
            if page is not None
            else Response({'count': len(items), 'results': serializer.data})
        )
        resp.data['reference_location'] = {'latitude': ref_coords[0], 'longitude': ref_coords[1]}
        resp.data['radius_km'] = radius_km
        resp.data['sort'] = sort
        resp.data['expand_radius_suggested'] = len(items) == 0 and radius_km is not None
        return resp


class BloodBankDetailView(generics.RetrieveAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = BloodBankSerializer
    queryset = BloodBank.objects.filter(verification_status=BloodBank.VerificationStatus.VERIFIED)


class BloodBankRegisterView(generics.CreateAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = BloodBankRegisterSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'sensitive'

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        blood_bank = serializer.save(
            submitted_by=request.user,
            verification_status=BloodBank.VerificationStatus.PENDING,
        )
        return Response(
            {
                'message': 'Blood bank submitted for administrator verification.',
                'blood_bank': BloodBankSerializer(blood_bank).data,
            },
            status=status.HTTP_201_CREATED,
        )


class BloodBankMeView(APIView):
    permission_classes = [IsBloodBank]

    def get(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'detail': 'Blood bank profile not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(BloodBankSerializer(bb).data)

    def patch(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'detail': 'Blood bank profile not found.'}, status=status.HTTP_404_NOT_FOUND)
        serializer = BloodBankProfileUpdateSerializer(bb, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(BloodBankSerializer(bb).data)


class BloodBankVerificationSubmitView(APIView):
    permission_classes = [IsBloodBank]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'results': []})
        qs = BloodBankVerification.objects.filter(blood_bank=bb)
        return Response({'results': BloodBankVerificationSerializer(qs, many=True).data})

    def post(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'detail': 'Blood bank profile not found.'}, status=status.HTTP_404_NOT_FOUND)
        serializer = BloodBankVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        verif = serializer.save(blood_bank=bb, submitted_by=request.user)
        return Response(BloodBankVerificationSerializer(verif).data, status=status.HTTP_201_CREATED)


class BloodBankDashboardView(APIView):
    permission_classes = [IsBloodBank]

    def get(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'detail': 'Blood bank profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        expire_stale_requests()
        for item in BloodInventoryItem.objects.filter(blood_bank=bb):
            item.sync_expiry_status()

        opted_in_donors = DonorProfile.objects.filter(
            consent_to_requests=True, user__is_active=True, user__is_suspended=False
        ).count()
        pending_invitations = DonationInvitation.objects.filter(
            blood_bank=bb, status=DonationInvitation.Status.INVITATION_SENT
        ).count()
        confirmed_appointments = DonationAppointment.objects.filter(
            blood_bank=bb, status=DonationAppointment.Status.CONFIRMED
        ).count()
        completed_donations = DonationAppointment.objects.filter(
            blood_bank=bb, status=DonationAppointment.Status.COMPLETED
        ).count() + DonationRecord.objects.filter(blood_bank_name=bb.name).count()
        unread_messages = Message.objects.filter(
            conversation__blood_bank=bb, is_read=False
        ).exclude(sender=request.user).count()
        open_requests = BloodRequest.objects.filter(status__in=BloodRequest.ACTIVE_STATUSES).count()
        inventory_alerts = BloodInventoryItem.objects.filter(
            blood_bank=bb,
            status__in=[BloodInventoryItem.StockStatus.NEAR_EXPIRY, BloodInventoryItem.StockStatus.EXPIRED],
        ).count()
        total_inventory_units = sum(
            i.units_available
            for i in BloodInventoryItem.objects.filter(
                blood_bank=bb,
                status__in=[BloodInventoryItem.StockStatus.AVAILABLE, BloodInventoryItem.StockStatus.NEAR_EXPIRY],
            )
        )
        upcoming_camps = BloodDonationCamp.objects.filter(
            blood_bank=bb, status__in=[BloodDonationCamp.Status.UPCOMING, BloodDonationCamp.Status.ONGOING]
        ).count()

        return Response({
            'blood_bank': BloodBankSerializer(bb).data,
            'metrics': {
                'opted_in_donors': opted_in_donors,
                'pending_invitations': pending_invitations,
                'confirmed_appointments': confirmed_appointments,
                'completed_donations': completed_donations,
                'unread_messages': unread_messages,
                'open_requests': open_requests,
                'inventory_alerts': inventory_alerts,
                'total_inventory_units': total_inventory_units,
                'upcoming_camps': upcoming_camps,
            },
        })


class BloodBankInventoryListCreateView(APIView):
    """Manage blood component stock batches, audit history, and expiry alerts (staff-verified)."""

    permission_classes = [IsBloodBank]

    def get(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'results': [], 'audit_history': []})
        items = list(BloodInventoryItem.objects.filter(blood_bank=bb))
        for item in items:
            item.sync_expiry_status()
        logs = AuditLog.objects.filter(
            target_type='BloodInventoryItem',
            details__blood_bank_id=str(bb.id),
        ).values('id', 'action', 'target_id', 'details', 'created_at')[:20]
        return Response({
            'results': BloodInventoryItemSerializer(items, many=True).data,
            'audit_history': list(logs),
        })

    def post(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'detail': 'Blood bank profile not found.'}, status=status.HTTP_404_NOT_FOUND)
        serializer = BloodInventoryItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = serializer.save(blood_bank=bb)
        item.sync_expiry_status()
        AuditLog.objects.create(
            actor=request.user,
            action='INVENTORY_BATCH_ADDED',
            target_type='BloodInventoryItem',
            target_id=str(item.id),
            details={
                'blood_bank_id': str(bb.id),
                'blood_group': item.blood_group,
                'component_type': item.component_type,
                'bag_batch_code': item.bag_batch_code,
                'units_available': item.units_available,
            },
        )
        return Response(BloodInventoryItemSerializer(item).data, status=status.HTTP_201_CREATED)


class BloodBankInventoryDetailView(APIView):
    permission_classes = [IsBloodBank]

    def patch(self, request, pk):
        bb = getattr(request.user, 'blood_bank_profile', None)
        item = BloodInventoryItem.objects.filter(id=pk, blood_bank=bb).first()
        if not item:
            return Response({'detail': 'Inventory batch not found.'}, status=status.HTTP_404_NOT_FOUND)
        prev_status = item.status
        serializer = BloodInventoryItemSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        updated.sync_expiry_status()
        AuditLog.objects.create(
            actor=request.user,
            action='INVENTORY_BATCH_UPDATED',
            target_type='BloodInventoryItem',
            target_id=str(updated.id),
            details={
                'blood_bank_id': str(bb.id),
                'bag_batch_code': updated.bag_batch_code,
                'from_status': prev_status,
                'to_status': updated.status,
                'units_available': updated.units_available,
            },
        )
        return Response(BloodInventoryItemSerializer(updated).data)


class PublicDonationCampListView(generics.ListAPIView):
    """Publicly discover upcoming verified blood donation camps across Karnataka."""

    permission_classes = [permissions.AllowAny]
    serializer_class = BloodDonationCampSerializer

    def get_queryset(self):
        qs = BloodDonationCamp.objects.select_related('blood_bank').prefetch_related('registrations').filter(
            blood_bank__verification_status=BloodBank.VerificationStatus.VERIFIED,
            status__in=[BloodDonationCamp.Status.UPCOMING, BloodDonationCamp.Status.ONGOING],
        )
        district = self.request.query_params.get('district', '').strip()
        city = self.request.query_params.get('city', '').strip()
        if district:
            canonical = normalize_karnataka_district(district)
            qs = qs.filter(district__iexact=canonical or district)
        if city:
            qs = qs.filter(city__icontains=city)
        return qs


class BloodBankCampListCreateView(APIView):
    permission_classes = [IsBloodBank]

    def get(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb:
            return Response({'results': []})
        camps = BloodDonationCamp.objects.select_related('blood_bank').prefetch_related('registrations').filter(blood_bank=bb)
        return Response({'results': BloodDonationCampSerializer(camps, many=True, context={'request': request}).data})

    def post(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb or bb.verification_status != BloodBank.VerificationStatus.VERIFIED:
            return Response({'detail': 'Only verified blood banks can create donation camps.'}, status=status.HTTP_403_FORBIDDEN)
        serializer = BloodDonationCampSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        camp = serializer.save(blood_bank=bb)
        return Response(BloodDonationCampSerializer(camp, context={'request': request}).data, status=status.HTTP_201_CREATED)


class BloodBankCampUpdateView(APIView):
    permission_classes = [IsBloodBank]

    def patch(self, request, pk):
        bb = getattr(request.user, 'blood_bank_profile', None)
        camp = BloodDonationCamp.objects.filter(id=pk, blood_bank=bb).first()
        if not camp:
            return Response({'detail': 'Camp not found.'}, status=status.HTTP_404_NOT_FOUND)
        serializer = BloodDonationCampSerializer(camp, data=request.data, partial=True, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class DonorCampRegisterView(APIView):
    permission_classes = [IsDonor]

    @transaction.atomic
    def post(self, request, pk):
        camp = BloodDonationCamp.objects.select_related('blood_bank').filter(
            id=pk,
            blood_bank__verification_status=BloodBank.VerificationStatus.VERIFIED,
            status__in=[BloodDonationCamp.Status.UPCOMING, BloodDonationCamp.Status.ONGOING],
        ).first()
        if not camp:
            return Response({'detail': 'Active donation camp not found.'}, status=status.HTTP_404_NOT_FOUND)

        donor = request.user.donor_profile
        existing = CampRegistration.objects.filter(camp=camp, donor=donor).first()
        if existing and existing.status != CampRegistration.Status.CANCELLED:
            return Response({'detail': 'You are already registered for this camp.'}, status=status.HTTP_400_BAD_REQUEST)

        active_regs = camp.registrations.exclude(status=CampRegistration.Status.CANCELLED).count()
        if active_regs >= camp.capacity:
            return Response({'detail': 'This donation camp has reached capacity.'}, status=status.HTTP_400_BAD_REQUEST)

        if existing:
            existing.status = CampRegistration.Status.REGISTERED
            existing.save(update_fields=['status'])
            reg = existing
        else:
            reg = CampRegistration.objects.create(camp=camp, donor=donor)

        create_and_push_notification(
            recipient=request.user,
            notification_type=Notification.NotificationType.CAMP_REMINDER,
            title=f'Camp Registration Confirmed: {camp.title}',
            message=f'Registered for {camp.title} on {camp.camp_date} at {camp.venue}. Present your QR token on arrival.',
        )
        return Response(CampRegistrationSerializer(reg).data, status=status.HTTP_201_CREATED)


class DonorCampCancelView(APIView):
    permission_classes = [IsDonor]

    def post(self, request, pk):
        camp = BloodDonationCamp.objects.filter(id=pk).first()
        if not camp:
            return Response({'detail': 'Camp not found.'}, status=status.HTTP_404_NOT_FOUND)
        reg = CampRegistration.objects.filter(camp=camp, donor=request.user.donor_profile).first()
        if not reg:
            return Response({'detail': 'Registration not found.'}, status=status.HTTP_404_NOT_FOUND)
        reg.status = CampRegistration.Status.CANCELLED
        reg.save(update_fields=['status'])
        return Response(CampRegistrationSerializer(reg).data)


class BloodBankCampQRCheckInView(APIView):
    permission_classes = [IsBloodBank]

    def post(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        token = (request.data.get('checkin_token') or '').strip()
        if not bb or not token:
            return Response({'detail': 'checkin_token is required.'}, status=status.HTTP_400_BAD_REQUEST)
        reg = CampRegistration.objects.select_related('camp', 'donor__user').filter(
            checkin_token=token, camp__blood_bank=bb
        ).first()
        if not reg:
            return Response({'detail': 'Invalid or unauthorized camp QR check-in token.'}, status=status.HTTP_404_NOT_FOUND)
        if reg.status == CampRegistration.Status.CANCELLED:
            return Response({'detail': 'Registration was cancelled.'}, status=status.HTTP_400_BAD_REQUEST)
        reg.status = CampRegistration.Status.ATTENDED
        reg.checked_in_at = timezone.now()
        reg.save(update_fields=['status', 'checked_in_at'])
        return Response(CampRegistrationSerializer(reg).data)


class BloodBankDonorManagementView(generics.ListAPIView):
    """Authorized Karnataka donor discovery for verified blood banks with optional Haversine distance sorting."""

    permission_classes = [IsBloodBank]
    serializer_class = BloodBankDonorDirectorySerializer

    def list(self, request, *args, **kwargs):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb or bb.verification_status != BloodBank.VerificationStatus.VERIFIED:
            return Response({
                'count': 0,
                'results': [],
                'verification_required': True,
                'detail': 'Administrator verification is required before searching opted-in donors.',
            })

        qs = DonorProfile.objects.select_related('user').filter(
            consent_to_requests=True,
            location_discovery_enabled=True,
            user__is_active=True,
            user__is_suspended=False,
        )
        blood_group = request.query_params.get('blood_group', '').strip()
        district = request.query_params.get('district', '').strip()
        city = request.query_params.get('city', '').strip()
        available_only = request.query_params.get('available_only', '').lower() == 'true'
        sort = request.query_params.get('sort', 'nearest')

        _, _, radius_km = validate_coordinates_and_radius(
            None, None, request.query_params.get('radius')
        )

        if blood_group:
            qs = qs.filter(blood_group=blood_group)
        if district and radius_km is None:
            canonical = normalize_karnataka_district(district)
            qs = qs.filter(district__iexact=canonical or district)
        if city:
            qs = qs.filter(city__icontains=city)
        if available_only:
            qs = qs.filter(is_available=True)

        if bb.latitude is not None and bb.longitude is not None:
            items = filter_and_sort_by_distance(
                qs, bb.latitude, bb.longitude, radius_km=radius_km, sort=sort
            )
        else:
            items = list(qs)

        page = self.paginate_queryset(items)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        return Response({'count': len(items), 'results': self.get_serializer(items, many=True).data})


class BloodBankRequestsView(generics.ListAPIView):
    permission_classes = [IsBloodBank]
    serializer_class = BloodRequestSerializer

    def get_queryset(self):
        expire_stale_requests()
        qs = (
            BloodRequest.objects.select_related('requester')
            .prefetch_related('responses__donor__user', 'conversations__blood_bank')
            .filter(status__in=BloodRequest.ACTIVE_STATUSES)
        )
        blood_group = self.request.query_params.get('blood_group', '').strip()
        city = self.request.query_params.get('city', '').strip()
        if blood_group:
            qs = qs.filter(blood_group=blood_group)
        if city:
            qs = qs.filter(city__icontains=city)
        return qs


class BloodBankRespondToRequestView(APIView):
    permission_classes = [IsBloodBank]

    def post(self, request, pk):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb or bb.verification_status != BloodBank.VerificationStatus.VERIFIED:
            return Response(
                {'detail': 'Only verified blood banks can respond to blood requests.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        blood_req = BloodRequest.objects.select_related('requester').filter(id=pk).first()
        if not blood_req:
            return Response({'detail': 'Blood request not found.'}, status=status.HTTP_404_NOT_FOUND)

        message_text = (request.data.get('message') or '').strip()
        if not message_text:
            return Response({'detail': 'A coordination message is required.'}, status=status.HTTP_400_BAD_REQUEST)

        conv, _ = Conversation.objects.get_or_create(
            blood_bank=bb,
            requester=blood_req.requester,
            donor=None,
            defaults={'subject': f'{blood_req.blood_group} Request — {blood_req.hospital_name}', 'blood_request': blood_req},
        )
        send_chat_message(conv, request.user, message_text)

        if blood_req.status in (BloodRequest.Status.PENDING, BloodRequest.Status.SEARCHING):
            blood_req.status = BloodRequest.Status.BLOOD_BANK_CONTACTED
            blood_req.save(update_fields=['status', 'updated_at'])

        create_and_push_notification(
            recipient=blood_req.requester,
            notification_type=Notification.NotificationType.BLOOD_BANK_RESPONDED,
            title=f'Blood Bank Responded: {bb.name}',
            message=f'{bb.name} ({bb.city}) responded to your {blood_req.blood_group} request. Check Messages to coordinate.',
            related_request=blood_req,
        )
        return Response({'conversation_id': str(conv.id), 'request_status': blood_req.status})


class BloodBankRecordDonationView(APIView):
    permission_classes = [IsBloodBank]

    def post(self, request):
        bb = getattr(request.user, 'blood_bank_profile', None)
        if not bb or bb.verification_status != BloodBank.VerificationStatus.VERIFIED:
            return Response({'detail': 'Only verified blood banks can record donation events.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = BloodBankRecordDonationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        record = serializer.save(blood_bank_name=bb.name, city=bb.city)
        donor = record.donor
        if not donor.last_donation_date or record.donation_date > donor.last_donation_date:
            donor.last_donation_date = record.donation_date
            donor.save(update_fields=['last_donation_date', 'updated_at'])

        create_and_push_notification(
            recipient=donor.user,
            notification_type=Notification.NotificationType.APPOINTMENT_COMPLETED,
            title=f'Donation Recorded by {bb.name}',
            message=f'Thank you! {bb.name} recorded {record.units_donated} unit(s) donated on {record.donation_date}.',
        )
        return Response({'id': str(record.id), 'message': 'Donation event recorded.'}, status=status.HTTP_201_CREATED)
