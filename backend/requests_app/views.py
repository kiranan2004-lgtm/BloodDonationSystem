from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.permissions import IsDonor, IsNotSuspended, IsRequester
from blood_banks.serializers import BloodBankSerializer
from core.constants import normalize_karnataka_district
from core.geo import validate_coordinates_and_radius
from donors.serializers import PublicDonorSearchSerializer
from notifications.models import Notification
from notifications.services import create_and_push_notification
from .models import BloodRequest, DonorResponse
from .serializers import (
    BloodRequestSerializer,
    BloodRequestUpdateSerializer,
    DonorOwnResponseSerializer,
    DonorRespondInputSerializer,
)
from .services import (
    expire_stale_requests,
    find_nearby_for_request,
    match_donors_for_request,
    respond_to_request,
)


class BloodRequestListCreateView(generics.ListCreateAPIView):
    """Create blood requests (Requesters) or list role-appropriate requests."""

    serializer_class = BloodRequestSerializer

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsRequester()]
        return [IsNotSuspended()]

    def get_throttles(self):
        if self.request.method == 'POST':
            self.throttle_scope = 'sensitive'
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def get_queryset(self):
        expire_stale_requests()
        user = self.request.user
        qs = BloodRequest.objects.select_related('requester').prefetch_related('responses__donor__user')

        if user.role == 'REQUESTER':
            qs = qs.filter(requester=user)
        elif user.role == 'DONOR':
            qs = qs.filter(status__in=BloodRequest.ACTIVE_STATUSES)
            only_matching = self.request.query_params.get('matching_only', 'false').lower() == 'true'
            donor_profile = getattr(user, 'donor_profile', None)
            if only_matching and donor_profile:
                qs = qs.filter(
                    Q(responses__donor=donor_profile)
                    | Q(blood_group=donor_profile.blood_group, state__iexact=donor_profile.state)
                ).distinct()
        # ADMIN sees all requests

        blood_group = self.request.query_params.get('blood_group', '').strip()
        district = self.request.query_params.get('district', '').strip()
        city = self.request.query_params.get('city', '').strip()
        status_filter = self.request.query_params.get('status', '').strip()

        if blood_group:
            qs = qs.filter(blood_group=blood_group)
        if district:
            canonical = normalize_karnataka_district(district)
            qs = qs.filter(district__iexact=canonical or district)
        if city:
            qs = qs.filter(city__icontains=city)
        if status_filter:
            qs = qs.filter(status=status_filter)

        return qs

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        raw_radius = request.data.get('search_radius_km', 25)
        _, _, radius_km = validate_coordinates_and_radius(None, None, raw_radius)
        include_all = str(raw_radius).strip().lower() == 'all'

        # Cross-user duplicate detection flag for admin review
        potential_dup = BloodRequest.objects.filter(
            blood_group=serializer.validated_data['blood_group'],
            hospital_name__iexact=serializer.validated_data['hospital_name'].strip(),
            required_date=serializer.validated_data['required_date'],
            status__in=BloodRequest.ACTIVE_STATUSES,
        ).first()

        blood_request = serializer.save(
            requester=request.user,
            duplicate_flag=bool(potential_dup),
            duplicate_of=potential_dup,
        )
        matched = match_donors_for_request(
            blood_request,
            radius_km=radius_km if not include_all else None,
            include_all=include_all,
        )
        blood_request.refresh_from_db()

        nearby_donors, nearby_banks = find_nearby_for_request(
            blood_request,
            radius_km=radius_km or 25.0,
            include_all=include_all,
        )

        out = BloodRequestSerializer(blood_request, context={'request': request}).data
        out['matched_donors_notified'] = len(matched)
        out['search_radius_km'] = None if include_all else (radius_km or 25.0)
        out['nearby_donors'] = PublicDonorSearchSerializer(nearby_donors[:25], many=True).data
        out['nearby_blood_banks'] = BloodBankSerializer(nearby_banks[:15], many=True).data
        out['expand_radius_suggested'] = len(nearby_donors) == 0 and not include_all
        return Response(out, status=status.HTTP_201_CREATED)


class BloodRequestExpandSearchView(APIView):
    """Expand search radius on an active request without creating a duplicate blood request."""

    permission_classes = [IsNotSuspended]

    def post(self, request, pk):
        expire_stale_requests()
        obj = BloodRequest.objects.select_related('requester').filter(id=pk).first()
        if not obj:
            return Response({'detail': 'Blood request not found.'}, status=status.HTTP_404_NOT_FOUND)
        if obj.requester_id != request.user.id and request.user.role != 'ADMIN':
            return Response({'detail': 'Only the request owner can expand search radius.'}, status=status.HTTP_403_FORBIDDEN)
        if obj.status in (BloodRequest.Status.FULFILLED, BloodRequest.Status.CANCELLED):
            return Response({'detail': 'Fulfilled or cancelled requests cannot be expanded.'}, status=status.HTTP_400_BAD_REQUEST)

        raw_radius = request.data.get('radius', 50)
        _, _, radius_km = validate_coordinates_and_radius(None, None, raw_radius)
        include_all = str(raw_radius).strip().lower() == 'all'

        newly_matched = []
        if obj.status in BloodRequest.ACTIVE_STATUSES:
            newly_matched = match_donors_for_request(
                obj,
                radius_km=radius_km if not include_all else None,
                include_all=include_all,
            )
        nearby_donors, nearby_banks = find_nearby_for_request(
            obj,
            radius_km=radius_km or 50.0,
            include_all=include_all,
        )

        return Response({
            'request_id': str(obj.id),
            'radius_km': None if include_all else radius_km,
            'newly_notified_count': len(newly_matched),
            'nearby_donors': PublicDonorSearchSerializer(nearby_donors[:25], many=True).data,
            'nearby_blood_banks': BloodBankSerializer(nearby_banks[:15], many=True).data,
            'expand_radius_suggested': len(nearby_donors) == 0 and not include_all,
            'message': (
                'No matching donors found nearby. Would you like to expand your search radius?'
                if len(nearby_donors) == 0 and not include_all
                else f'Found {len(nearby_donors)} consenting donor(s) and {len(nearby_banks)} verified blood bank(s).'
            ),
        })


class BloodRequestDetailView(APIView):
    permission_classes = [IsNotSuspended]

    def _get_object(self, pk):
        expire_stale_requests()
        return BloodRequest.objects.select_related('requester').filter(id=pk).first()

    def get(self, request, pk):
        obj = self._get_object(pk)
        if not obj:
            return Response({'detail': 'Blood request not found.'}, status=status.HTTP_404_NOT_FOUND)
        if request.user.role == 'REQUESTER' and obj.requester_id != request.user.id:
            return Response({'detail': 'Not authorized to view this request.'}, status=status.HTTP_403_FORBIDDEN)
        return Response(BloodRequestSerializer(obj, context={'request': request}).data)

    def patch(self, request, pk):
        obj = self._get_object(pk)
        if not obj:
            return Response({'detail': 'Blood request not found.'}, status=status.HTTP_404_NOT_FOUND)
        if obj.requester_id != request.user.id and request.user.role != 'ADMIN':
            return Response({'detail': 'Only the request owner can update this request.'}, status=status.HTTP_403_FORBIDDEN)
        if obj.status not in BloodRequest.ACTIVE_STATUSES:
            return Response({'detail': 'Completed or cancelled requests cannot be edited.'}, status=status.HTTP_400_BAD_REQUEST)
        serializer = BloodRequestUpdateSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(BloodRequestSerializer(obj, context={'request': request}).data)


class BloodRequestCancelView(APIView):
    permission_classes = [IsNotSuspended]

    def post(self, request, pk):
        obj = BloodRequest.objects.filter(id=pk).first()
        if not obj:
            return Response({'detail': 'Blood request not found.'}, status=status.HTTP_404_NOT_FOUND)
        if obj.requester_id != request.user.id and request.user.role != 'ADMIN':
            return Response({'detail': 'Only the requester or an admin can cancel this request.'}, status=status.HTTP_403_FORBIDDEN)
        if obj.status in (BloodRequest.Status.FULFILLED, BloodRequest.Status.CANCELLED, BloodRequest.Status.EXPIRED):
            return Response({'detail': f'Request is already {obj.get_status_display()}.'}, status=status.HTTP_400_BAD_REQUEST)

        obj.status = BloodRequest.Status.CANCELLED
        obj.save(update_fields=['status', 'updated_at'])

        for resp in obj.responses.select_related('donor__user').filter(
            status__in=[DonorResponse.ResponseStatus.NOTIFIED, DonorResponse.ResponseStatus.ACCEPTED]
        ):
            create_and_push_notification(
                recipient=resp.donor.user,
                notification_type=Notification.NotificationType.REQUEST_CANCELLED,
                title=f'Blood Request Cancelled ({obj.blood_group})',
                message=f'The {obj.blood_group} request at {obj.hospital_name}, {obj.city} has been cancelled.',
                related_request=obj,
            )

        return Response(BloodRequestSerializer(obj, context={'request': request}).data)


class BloodRequestResolveView(APIView):
    permission_classes = [IsNotSuspended]

    def post(self, request, pk):
        obj = BloodRequest.objects.filter(id=pk).first()
        if not obj:
            return Response({'detail': 'Blood request not found.'}, status=status.HTTP_404_NOT_FOUND)
        if obj.requester_id != request.user.id and request.user.role != 'ADMIN':
            return Response({'detail': 'Only the requester or an admin can mark this request fulfilled.'}, status=status.HTTP_403_FORBIDDEN)
        if obj.status in (BloodRequest.Status.CANCELLED, BloodRequest.Status.EXPIRED):
            return Response({'detail': f'Cannot mark a {obj.get_status_display()} request as fulfilled.'}, status=status.HTTP_400_BAD_REQUEST)

        obj.status = BloodRequest.Status.FULFILLED
        obj.save(update_fields=['status', 'updated_at'])

        for resp in obj.responses.select_related('donor__user').filter(
            status__in=[DonorResponse.ResponseStatus.NOTIFIED, DonorResponse.ResponseStatus.ACCEPTED]
        ):
            create_and_push_notification(
                recipient=resp.donor.user,
                notification_type=Notification.NotificationType.REQUEST_FULFILLED,
                title=f'Blood Request Fulfilled ({obj.blood_group})',
                message=f'The {obj.blood_group} request at {obj.hospital_name}, {obj.city} has been marked fulfilled. Thank you!',
                related_request=obj,
            )

        return Response(BloodRequestSerializer(obj, context={'request': request}).data)


class DonorRespondView(APIView):
    permission_classes = [IsDonor]

    def post(self, request, pk):
        expire_stale_requests()
        obj = BloodRequest.objects.filter(id=pk).first()
        if not obj:
            return Response({'detail': 'Blood request not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = DonorRespondInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        donor_profile = request.user.donor_profile
        try:
            response_obj = respond_to_request(
                blood_request=obj,
                donor_profile=donor_profile,
                decision=serializer.validated_data['decision'],
                message=serializer.validated_data.get('message', ''),
                share_contact=serializer.validated_data.get('share_contact', False),
            )
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(DonorOwnResponseSerializer(response_obj, context={'request': request}).data, status=status.HTTP_200_OK)


class DonorResponseHistoryView(generics.ListAPIView):
    permission_classes = [IsDonor]
    serializer_class = DonorOwnResponseSerializer

    def get_queryset(self):
        return (
            DonorResponse.objects.select_related('blood_request__requester', 'donor__user')
            .filter(donor=self.request.user.donor_profile)
        )
