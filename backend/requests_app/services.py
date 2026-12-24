"""
Dedicated Donor Matching Service Module.

CRITICAL MEDICAL SAFETY NOTICE:
Blood-group matching in this module is ONLY a preliminary discovery filter.
It does NOT establish transfusion compatibility or donor medical eligibility.
Actual donor screening, cross-matching, and donation must be handled exclusively
by licensed blood banks and qualified healthcare professionals.
"""
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from blood_banks.models import BloodBank
from core.geo import filter_and_sort_by_distance, haversine_km
from donors.models import DonorProfile
from notifications.models import Notification
from notifications.services import create_and_push_notification
from .models import BloodRequest, DonorResponse


@transaction.atomic
def expire_stale_requests():
    """Expire active blood requests past expires_at and notify their requesters."""
    now = timezone.now()
    stale = list(
        BloodRequest.objects.select_related('requester').filter(
            status__in=BloodRequest.ACTIVE_STATUSES,
            expires_at__lt=now,
        )
    )
    if not stale:
        return 0
    stale_ids = [r.id for r in stale]
    updated = BloodRequest.objects.filter(id__in=stale_ids).update(
        status=BloodRequest.Status.EXPIRED, updated_at=now
    )
    for req in stale:
        create_and_push_notification(
            recipient=req.requester,
            notification_type=Notification.NotificationType.REQUEST_EXPIRED,
            title=f'Blood Request Expired ({req.blood_group})',
            message=(
                f'Your {req.blood_group} request for {req.hospital_name}, {req.city} expired automatically. '
                'If blood is still needed, please create a fresh request or contact verified blood banks directly.'
            ),
            related_request=req,
        )
    return updated


def find_nearby_for_request(
    blood_request: BloodRequest,
    radius_km: float | None = 25.0,
    *,
    include_all: bool = False,
):
    """Return distance-sorted nearby opted-in donors and verified blood banks for a request."""
    donors_qs = (
        DonorProfile.objects.select_related('user')
        .filter(
            blood_group=blood_request.blood_group,
            consent_to_requests=True,
            is_available=True,
            location_discovery_enabled=True,
            user__is_active=True,
            user__is_suspended=False,
        )
        .exclude(user=blood_request.requester)
    )
    banks_qs = BloodBank.objects.filter(verification_status=BloodBank.VerificationStatus.VERIFIED)

    effective_radius = None if include_all else (radius_km if radius_km is not None else 25.0)
    if blood_request.latitude is not None and blood_request.longitude is not None:
        nearby_donors = filter_and_sort_by_distance(
            donors_qs, blood_request.latitude, blood_request.longitude, radius_km=effective_radius, sort='nearest'
        )
        nearby_banks = filter_and_sort_by_distance(
            banks_qs, blood_request.latitude, blood_request.longitude, radius_km=effective_radius, sort='nearest'
        )
    else:
        nearby_donors = list(donors_qs.filter(district__iexact=blood_request.district))
        nearby_banks = list(banks_qs.filter(district__iexact=blood_request.district))

    return nearby_donors, nearby_banks


@transaction.atomic
def match_donors_for_request(
    blood_request: BloodRequest,
    radius_km: float | None = None,
    *,
    include_all: bool = False,
):
    if blood_request.status not in BloodRequest.ACTIVE_STATUSES:
        return []

    max_radius = None if include_all else (
        radius_km if radius_km is not None else getattr(settings, 'DEFAULT_MATCH_RADIUS_KM', 50.0)
    )

    candidates = (
        DonorProfile.objects.select_related('user')
        .filter(
            blood_group=blood_request.blood_group,
            consent_to_requests=True,
            notifications_enabled=True,
            is_available=True,
            location_discovery_enabled=True,
            user__is_active=True,
            user__is_suspended=False,
        )
        .exclude(user=blood_request.requester)
    )

    already_notified_donor_ids = set(
        DonorResponse.objects.filter(blood_request=blood_request).values_list('donor_id', flat=True)
    )
    from communications.models import DonationInvitation
    already_invited_donor_ids = set(
        DonationInvitation.objects.filter(blood_request=blood_request).values_list('donor_id', flat=True)
    )
    excluded_ids = already_notified_donor_ids | already_invited_donor_ids

    matched_pairs = []
    for donor in candidates:
        if donor.id in excluded_ids:
            continue

        same_district = donor.district.strip().lower() == blood_request.district.strip().lower()
        same_city = donor.city.strip().lower() == blood_request.city.strip().lower()

        dist_km = None
        if (
            donor.latitude is not None
            and donor.longitude is not None
            and blood_request.latitude is not None
            and blood_request.longitude is not None
        ):
            dist_km = haversine_km(
                blood_request.latitude,
                blood_request.longitude,
                donor.latitude,
                donor.longitude,
            )

        if include_all:
            is_match = True
        elif max_radius is not None and dist_km is not None:
            is_match = dist_km <= float(max_radius)
        else:
            is_match = same_city or same_district

        if is_match:
            matched_pairs.append((donor, dist_km))

    matched_pairs.sort(key=lambda item: (item[1] is None, item[1] or 0.0))

    created_responses = []
    for donor, dist_km in matched_pairs:
        response, created = DonorResponse.objects.get_or_create(
            blood_request=blood_request,
            donor=donor,
            defaults={'status': DonorResponse.ResponseStatus.NOTIFIED},
        )
        if created:
            created_responses.append(response)
            dist_label = f' (~{dist_km:.1f} km away)' if dist_km is not None else ''
            create_and_push_notification(
                recipient=donor.user,
                notification_type=Notification.NotificationType.NEW_MATCHING_REQUEST,
                title=f'Matching {blood_request.blood_group} Request in {blood_request.city}{dist_label}',
                message=(
                    f'{blood_request.units_required} unit(s) of {blood_request.blood_group} needed at '
                    f'{blood_request.hospital_name}, {blood_request.city} ({blood_request.district}){dist_label}. '
                    f'Urgency: {blood_request.get_urgency_display()}. '
                    f'Preliminary match only — please follow licensed blood bank screening.'
                ),
                related_request=blood_request,
            )

    if created_responses and blood_request.status == BloodRequest.Status.PENDING:
        blood_request.status = BloodRequest.Status.SEARCHING
        blood_request.save(update_fields=['status', 'updated_at'])

    return created_responses


@transaction.atomic
def respond_to_request(
    blood_request: BloodRequest,
    donor_profile: DonorProfile,
    decision: str,
    message: str = '',
    share_contact: bool = False,
):
    if blood_request.status not in BloodRequest.ACTIVE_STATUSES:
        raise ValueError(f'Cannot respond to a request with status "{blood_request.get_status_display()}".')

    if donor_profile.user_id == blood_request.requester_id:
        raise ValueError('You cannot respond to your own blood request.')

    existing = DonorResponse.objects.filter(blood_request=blood_request, donor=donor_profile).first()
    if existing and existing.status in (
        DonorResponse.ResponseStatus.ACCEPTED,
        DonorResponse.ResponseStatus.DECLINED,
    ):
        raise ValueError('You have already submitted a response for this request.')

    target_status = (
        DonorResponse.ResponseStatus.ACCEPTED
        if decision == 'ACCEPT'
        else DonorResponse.ResponseStatus.DECLINED
    )

    if existing:
        existing.status = target_status
        existing.message = message
        existing.contact_shared_with_requester = bool(
            share_contact and target_status == DonorResponse.ResponseStatus.ACCEPTED
        )
        existing.responded_at = timezone.now()
        existing.save()
        response_obj = existing
    else:
        response_obj = DonorResponse.objects.create(
            blood_request=blood_request,
            donor=donor_profile,
            status=target_status,
            message=message,
            contact_shared_with_requester=bool(
                share_contact and target_status == DonorResponse.ResponseStatus.ACCEPTED
            ),
            responded_at=timezone.now(),
        )

    if target_status == DonorResponse.ResponseStatus.ACCEPTED:
        if blood_request.status in (BloodRequest.Status.PENDING, BloodRequest.Status.SEARCHING):
            blood_request.status = BloodRequest.Status.RESPONSES_RECEIVED
            blood_request.save(update_fields=['status', 'updated_at'])

        create_and_push_notification(
            recipient=blood_request.requester,
            notification_type=Notification.NotificationType.DONOR_ACCEPTED,
            title=f'Donor Responded for {blood_request.blood_group} Request',
            message=(
                f'A voluntary donor ({donor_profile.anonymized_display_name}) accepted your request for '
                f'{blood_request.hospital_name}, {blood_request.city}. Coordinate screening with the hospital blood bank.'
            ),
            related_request=blood_request,
        )
    else:
        create_and_push_notification(
            recipient=blood_request.requester,
            notification_type=Notification.NotificationType.DONOR_DECLINED,
            title='Donor Declined Request',
            message=(
                f'A notified donor was unable to donate for your {blood_request.blood_group} request in '
                f'{blood_request.city}.'
            ),
            related_request=blood_request,
        )

    return response_obj
