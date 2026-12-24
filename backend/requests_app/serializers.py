from django.utils import timezone
from rest_framework import serializers
from core.constants import DEFAULT_STATE, normalize_karnataka_district, resolve_coordinates
from .models import BloodRequest, DonorResponse


class DonorResponseForRequesterSerializer(serializers.ModelSerializer):
    """Shows donor response to the owning requester with consent-gated contact sharing."""

    donor_name = serializers.SerializerMethodField()
    donor_city = serializers.CharField(source='donor.city', read_only=True)
    donor_verification = serializers.CharField(source='donor.verification_status', read_only=True)
    preferred_contact_method = serializers.CharField(source='donor.preferred_contact_method', read_only=True)
    shared_contact = serializers.SerializerMethodField()

    class Meta:
        model = DonorResponse
        fields = (
            'id',
            'donor_name',
            'donor_city',
            'donor_verification',
            'preferred_contact_method',
            'status',
            'message',
            'contact_shared_with_requester',
            'shared_contact',
            'responded_at',
            'created_at',
        )

    def get_donor_name(self, obj):
        return obj.donor.anonymized_display_name

    def get_shared_contact(self, obj):
        if (
            obj.status == DonorResponse.ResponseStatus.ACCEPTED
            and obj.contact_shared_with_requester
        ):
            method = obj.donor.preferred_contact_method
            if method == 'EMAIL':
                return {'method': 'EMAIL', 'value': obj.donor.user.email}
            if method == 'PHONE' and obj.donor.user.phone:
                return {'method': 'PHONE', 'value': obj.donor.user.phone}
            return {'method': 'IN_APP', 'value': 'Coordinate via hospital blood bank desk'}
        return None


class BloodRequestSerializer(serializers.ModelSerializer):
    """Blood request serializer keeping requester personal contact details private."""

    requester_name = serializers.SerializerMethodField()
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    urgency_label = serializers.CharField(source='get_urgency_display', read_only=True)
    contact_preference_label = serializers.CharField(source='get_contact_preference_display', read_only=True)
    notified_count = serializers.SerializerMethodField()
    accepted_count = serializers.SerializerMethodField()
    declined_count = serializers.SerializerMethodField()
    my_response_status = serializers.SerializerMethodField()
    responses = serializers.SerializerMethodField()
    blood_bank_conversations = serializers.SerializerMethodField()
    state = serializers.CharField(max_length=100, required=False, default=DEFAULT_STATE)

    class Meta:
        model = BloodRequest
        fields = (
            'id',
            'requester_name',
            'blood_group',
            'units_required',
            'state',
            'district',
            'city',
            'locality',
            'latitude',
            'longitude',
            'hospital_name',
            'hospital_address',
            'hospital_contact',
            'contact_preference',
            'contact_preference_label',
            'required_date',
            'urgency',
            'urgency_label',
            'description',
            'status',
            'status_label',
            'duplicate_flag',
            'expires_at',
            'notified_count',
            'accepted_count',
            'declined_count',
            'my_response_status',
            'responses',
            'blood_bank_conversations',
            'created_at',
            'updated_at',
        )
        read_only_fields = (
            'id',
            'requester_name',
            'status',
            'duplicate_flag',
            'expires_at',
            'created_at',
            'updated_at',
        )

    def get_requester_name(self, obj):
        parts = obj.requester.full_name.strip().split()
        if not parts:
            return 'Requester'
        return f'{parts[0]} {parts[-1][0].upper()}.' if len(parts) > 1 else parts[0]

    def get_notified_count(self, obj):
        return obj.responses.count()

    def get_accepted_count(self, obj):
        return obj.responses.filter(status=DonorResponse.ResponseStatus.ACCEPTED).count()

    def get_declined_count(self, obj):
        return obj.responses.filter(status=DonorResponse.ResponseStatus.DECLINED).count()

    def get_my_response_status(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated and request.user.role == 'DONOR':
            donor_profile = getattr(request.user, 'donor_profile', None)
            if donor_profile:
                resp = obj.responses.filter(donor=donor_profile).first()
                return resp.status if resp else None
        return None

    def get_responses(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            if request.user.id == obj.requester_id or request.user.role == 'ADMIN':
                accepted_or_responded = obj.responses.select_related('donor__user').exclude(
                    status=DonorResponse.ResponseStatus.NOTIFIED
                )
                return DonorResponseForRequesterSerializer(accepted_or_responded, many=True).data
        return []

    def get_blood_bank_conversations(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated and (
            request.user.id == obj.requester_id or request.user.role == 'ADMIN'
        ):
            return [
                {
                    'conversation_id': str(c.id),
                    'blood_bank_name': c.blood_bank.name,
                    'blood_bank_city': c.blood_bank.city,
                }
                for c in obj.conversations.select_related('blood_bank').all()
            ]
        return []

    def validate_units_required(self, value):
        if value < 1 or value > 20:
            raise serializers.ValidationError('Units required must be between 1 and 20.')
        return value

    def validate_required_date(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError('Required date cannot be in the past.')
        return value

    def validate_district(self, value):
        canonical = normalize_karnataka_district(value)
        if not canonical:
            raise serializers.ValidationError(
                f'"{value}" is not a supported Karnataka district. LifeLink operates exclusively in Karnataka.'
            )
        return canonical

    def validate(self, attrs):
        attrs['state'] = DEFAULT_STATE
        lat = attrs.get('latitude')
        lon = attrs.get('longitude')
        if (lat is not None) != (lon is not None):
            raise serializers.ValidationError({'coordinates': 'Both latitude and longitude must be provided together.'})
        if lat is not None and (float(lat) < -90 or float(lat) > 90):
            raise serializers.ValidationError({'latitude': 'Latitude must be between -90 and 90.'})
        if lon is not None and (float(lon) < -180 or float(lon) > 180):
            raise serializers.ValidationError({'longitude': 'Longitude must be between -180 and 180.'})
        if lat is None and attrs.get('district'):
            coords = resolve_coordinates(
                attrs.get('district', ''),
                city=attrs.get('city', ''),
                locality=attrs.get('locality', ''),
            )
            if coords:
                attrs['latitude'], attrs['longitude'] = coords

        request = self.context.get('request')
        if request and request.method == 'POST':
            blood_group = attrs.get('blood_group')
            hospital_name = attrs.get('hospital_name', '').strip()
            required_date = attrs.get('required_date')
            duplicate_exists = BloodRequest.objects.filter(
                requester=request.user,
                blood_group=blood_group,
                hospital_name__iexact=hospital_name,
                required_date=required_date,
                status__in=BloodRequest.ACTIVE_STATUSES,
            ).exists()
            if duplicate_exists:
                raise serializers.ValidationError(
                    'An active blood request with the same blood group, hospital, and required date already exists.'
                )
        return attrs


class BloodRequestUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = BloodRequest
        fields = ('hospital_address', 'hospital_contact', 'contact_preference', 'required_date', 'urgency', 'description')

    def validate_required_date(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError('Required date cannot be in the past.')
        return value


class DonorRespondInputSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=['ACCEPT', 'DECLINE'])
    message = serializers.CharField(max_length=500, required=False, allow_blank=True)
    share_contact = serializers.BooleanField(required=False, default=False)


class DonorOwnResponseSerializer(serializers.ModelSerializer):
    blood_request = BloodRequestSerializer(read_only=True)

    class Meta:
        model = DonorResponse
        fields = (
            'id',
            'blood_request',
            'status',
            'message',
            'contact_shared_with_requester',
            'responded_at',
            'created_at',
        )
