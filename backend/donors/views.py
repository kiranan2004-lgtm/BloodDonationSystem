from datetime import timedelta
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsDonor
from communications.models import DonationAppointment
from core.constants import normalize_karnataka_district
from core.geo import (
    filter_and_sort_by_distance,
    resolve_reference_coordinates,
    validate_coordinates_and_radius,
)
from .models import DonationRecord, DonorProfile
from .serializers import (
    DonationRecordSerializer,
    DonorAvailabilitySerializer,
    DonorSelfProfileSerializer,
    PublicDonorSearchSerializer,
)


def _filtered_donor_queryset(query_params, *, filter_by_district: bool = True):
    qs = DonorProfile.objects.select_related('user').filter(
        user__is_active=True,
        user__is_suspended=False,
        consent_to_requests=True,
        location_discovery_enabled=True,
    )
    blood_group = query_params.get('blood_group', '').strip()
    district = query_params.get('district', '').strip()
    city = query_params.get('city', '').strip()
    locality = query_params.get('locality', '').strip()
    available_only = query_params.get('available_only', 'true').lower() == 'true'

    if blood_group:
        qs = qs.filter(blood_group=blood_group)
    if filter_by_district and district:
        canonical = normalize_karnataka_district(district)
        qs = qs.filter(district__iexact=canonical or district)
    if filter_by_district and city:
        qs = qs.filter(city__icontains=city)
    if filter_by_district and locality:
        qs = qs.filter(locality__icontains=locality)
    if available_only:
        qs = qs.filter(is_available=True)
    return qs


class DonorDirectoryView(generics.ListAPIView):
    """Privacy-aware Karnataka donor search supporting district/city and optional Haversine radius sorting."""

    permission_classes = [permissions.AllowAny]
    serializer_class = PublicDonorSearchSerializer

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

        filter_strict = scope == 'strict_district'
        qs = _filtered_donor_queryset(request.query_params, filter_by_district=filter_strict)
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
            resp.data['empty_prompt'] = (
                'No matching donors found nearby. Would you like to expand your search radius?'
                if len(items) == 0
                else ''
            )
            return resp
        return Response(self.get_serializer(items, many=True).data)


class NearbyDonorsView(generics.ListAPIView):
    """Dedicated paginated Karnataka nearest-donor Haversine discovery endpoint."""

    permission_classes = [permissions.AllowAny]
    serializer_class = PublicDonorSearchSerializer

    def list(self, request, *args, **kwargs):
        lat, lon, radius_km = validate_coordinates_and_radius(
            request.query_params.get('latitude'),
            request.query_params.get('longitude'),
            request.query_params.get('radius', '10'),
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

        # In nearby_districts / all_karnataka scope, district & city define the reference coordinates,
        # allowing Haversine radius search across adjacent Karnataka districts.
        filter_strict = scope == 'strict_district'
        qs = _filtered_donor_queryset(request.query_params, filter_by_district=filter_strict)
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
        resp.data['scope'] = scope
        resp.data['expand_radius_suggested'] = len(items) == 0 and radius_km is not None
        resp.data['empty_prompt'] = (
            'No matching donors found nearby. Would you like to expand your search radius?'
            if len(items) == 0
            else ''
        )
        return resp


class DonorMeView(APIView):
    permission_classes = [IsDonor]

    def get(self, request):
        profile = request.user.donor_profile
        return Response(DonorSelfProfileSerializer(profile).data)

    def patch(self, request):
        profile = request.user.donor_profile
        serializer = DonorSelfProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class DonorAvailabilityView(APIView):
    permission_classes = [IsDonor]

    def patch(self, request):
        profile = request.user.donor_profile
        serializer = DonorAvailabilitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if 'consent_to_requests' in data:
            profile.consent_to_requests = data['consent_to_requests']
            profile.consent_updated_at = timezone.now()
            if not profile.consent_to_requests:
                profile.notifications_enabled = False

        if 'notifications_enabled' in data:
            if data['notifications_enabled'] and not profile.consent_to_requests:
                return Response(
                    {'detail': 'Explicit consent is required before enabling notifications.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            profile.notifications_enabled = data['notifications_enabled']

        if 'is_available' in data:
            profile.is_available = data['is_available']

        if 'location_discovery_enabled' in data:
            profile.location_discovery_enabled = data['location_discovery_enabled']

        profile.save()
        return Response(DonorSelfProfileSerializer(profile).data)


class DonorDonationHistoryView(generics.ListCreateAPIView):
    permission_classes = [IsDonor]
    serializer_class = DonationRecordSerializer

    def get_queryset(self):
        return DonationRecord.objects.filter(donor=self.request.user.donor_profile)

    def perform_create(self, serializer):
        record = serializer.save(donor=self.request.user.donor_profile)
        profile = self.request.user.donor_profile
        if not profile.last_donation_date or record.donation_date > profile.last_donation_date:
            profile.last_donation_date = record.donation_date
            profile.save(update_fields=['last_donation_date', 'updated_at'])


class DonorMilestonesAndRemindersView(APIView):
    """Return voluntary donor milestones and informational donation/appointment reminders."""

    permission_classes = [IsDonor]

    def get(self, request):
        profile = request.user.donor_profile
        records = DonationRecord.objects.filter(donor=profile)
        total_donations = records.count()
        total_units = sum(r.units_donated for r in records)

        badges = [
            {
                'code': 'FIRST_DROP',
                'title': 'First Voluntary Donation',
                'target': 1,
                'earned': total_donations >= 1,
            },
            {
                'code': 'BRONZE_LIFESAVER',
                'title': 'Bronze Supporter (3 Donations)',
                'target': 3,
                'earned': total_donations >= 3,
            },
            {
                'code': 'SILVER_GUARDIAN',
                'title': 'Silver Guardian (5 Donations)',
                'target': 5,
                'earned': total_donations >= 5,
            },
            {
                'code': 'GOLD_HERO',
                'title': 'Gold Hero (10 Donations)',
                'target': 10,
                'earned': total_donations >= 10,
            },
        ]

        today = timezone.localdate()
        days_since_last = None
        next_window_date = None
        interval_reminder = None

        if profile.last_donation_date:
            days_since_last = (today - profile.last_donation_date).days
            next_window_date = profile.last_donation_date + timedelta(days=90)
            if days_since_last >= 90:
                interval_reminder = (
                    f'It has been {days_since_last} days since your last recorded donation. '
                    'If you wish to donate again, licensed blood bank staff will perform clinical eligibility screening on site.'
                )
            else:
                remaining = 90 - days_since_last
                interval_reminder = (
                    f'{remaining} day(s) remaining in a standard 90-day recovery interval since {profile.last_donation_date}. '
                    'Consult licensed blood bank professionals for personalized screening.'
                )

        upcoming_appts = DonationAppointment.objects.select_related('blood_bank').filter(
            donor=profile,
            status__in=['PROPOSED', 'CONFIRMED', 'RESCHEDULED'],
            proposed_datetime__gte=timezone.now(),
        )[:5]

        reminders = [
            {
                'id': f'appt-{a.id}',
                'type': 'APPOINTMENT',
                'title': f'Upcoming Appointment at {a.blood_bank.name}',
                'detail': f'{a.get_status_display()} for {a.proposed_datetime.strftime("%d %b %Y, %I:%M %p")}',
            }
            for a in upcoming_appts
        ]
        if interval_reminder:
            reminders.append({
                'id': 'interval-90d',
                'type': 'INTERVAL',
                'title': 'Voluntary Donation Interval Tracker',
                'detail': interval_reminder,
            })

        return Response({
            'total_donations': total_donations,
            'total_units_donated': total_units,
            'last_donation_date': profile.last_donation_date,
            'days_since_last_donation': days_since_last,
            'suggested_window_date': next_window_date,
            'badges': badges,
            'reminders': reminders,
        })
