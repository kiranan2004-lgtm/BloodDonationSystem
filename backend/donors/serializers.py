from django.utils import timezone
from rest_framework import serializers
from core.constants import DEFAULT_STATE, normalize_karnataka_district, resolve_coordinates
from core.geo import round_approximate_coord
from .models import DonationRecord, DonorProfile


class PublicDonorSearchSerializer(serializers.ModelSerializer):
    """Privacy-aware donor discovery serializer: never exposes email, phone, or exact home coordinates."""

    display_name = serializers.SerializerMethodField()
    verification_label = serializers.CharField(source='get_verification_status_display', read_only=True)
    distance_km = serializers.SerializerMethodField()
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()

    class Meta:
        model = DonorProfile
        fields = (
            'id',
            'display_name',
            'blood_group',
            'state',
            'district',
            'city',
            'locality',
            'latitude',
            'longitude',
            'distance_km',
            'is_available',
            'location_discovery_enabled',
            'verification_status',
            'verification_label',
            'preferred_contact_method',
        )

    def get_display_name(self, obj):
        return obj.anonymized_display_name

    def get_distance_km(self, obj):
        return getattr(obj, 'distance_km', None)

    def get_latitude(self, obj):
        return round_approximate_coord(obj.latitude, 2)

    def get_longitude(self, obj):
        return round_approximate_coord(obj.longitude, 2)


class DonorSelfProfileSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source='user.full_name', required=False)
    email = serializers.EmailField(source='user.email', read_only=True)
    phone = serializers.CharField(source='user.phone', required=False, allow_blank=True)

    class Meta:
        model = DonorProfile
        fields = (
            'id',
            'full_name',
            'email',
            'phone',
            'blood_group',
            'state',
            'district',
            'city',
            'locality',
            'latitude',
            'longitude',
            'preferred_contact_method',
            'is_available',
            'notifications_enabled',
            'consent_to_requests',
            'location_discovery_enabled',
            'consent_updated_at',
            'verification_status',
            'verification_notes',
            'last_donation_date',
            'created_at',
            'updated_at',
        )
        read_only_fields = (
            'id',
            'email',
            'consent_updated_at',
            'verification_status',
            'verification_notes',
            'created_at',
            'updated_at',
        )

    def validate_district(self, value):
        if value:
            canonical = normalize_karnataka_district(value)
            if not canonical:
                raise serializers.ValidationError(
                    f'"{value}" is not a supported Karnataka district. LifeLink operates exclusively in Karnataka.'
                )
            return canonical
        return value

    def validate(self, attrs):
        notifications = attrs.get('notifications_enabled')
        consent = attrs.get('consent_to_requests', self.instance.consent_to_requests if self.instance else False)
        if notifications and not consent:
            raise serializers.ValidationError({
                'notifications_enabled': 'Explicit consent is required to enable request notifications.'
            })
        lat = attrs.get('latitude')
        lon = attrs.get('longitude')
        if lat is not None and (float(lat) < -90 or float(lat) > 90):
            raise serializers.ValidationError({'latitude': 'Latitude must be between -90 and 90.'})
        if lon is not None and (float(lon) < -180 or float(lon) > 180):
            raise serializers.ValidationError({'longitude': 'Longitude must be between -180 and 180.'})
        return attrs

    def update(self, instance, validated_data):
        user_data = validated_data.pop('user', {})
        user = instance.user
        user_dirty = False
        for attr in ('full_name', 'phone'):
            if attr in user_data:
                setattr(user, attr, user_data[attr])
                user_dirty = True

        validated_data['state'] = DEFAULT_STATE
        location_changed = any(k in validated_data for k in ('district', 'city', 'locality'))
        explicit_coords = 'latitude' in validated_data or 'longitude' in validated_data
        for attr, val in validated_data.items():
            if attr == 'consent_to_requests' and val != instance.consent_to_requests:
                instance.consent_updated_at = timezone.now()
                if not val:
                    instance.notifications_enabled = False
            setattr(instance, attr, val)

        if location_changed and not explicit_coords:
            coords = resolve_coordinates(instance.district, city=instance.city, locality=instance.locality)
            if coords:
                instance.latitude, instance.longitude = coords
        if location_changed:
            user.state = DEFAULT_STATE
            user.district = instance.district
            user.city = instance.city
            user.locality = instance.locality
            user_dirty = True

        if user_dirty:
            user.save()
        instance.save()
        return instance


class DonorAvailabilitySerializer(serializers.Serializer):
    is_available = serializers.BooleanField(required=False)
    notifications_enabled = serializers.BooleanField(required=False)
    consent_to_requests = serializers.BooleanField(required=False)
    location_discovery_enabled = serializers.BooleanField(required=False)


class DonationRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = DonationRecord
        fields = (
            'id',
            'blood_request',
            'blood_bank_name',
            'city',
            'donation_date',
            'units_donated',
            'notes',
            'created_at',
        )
        read_only_fields = ('id', 'created_at')

    def validate_units_donated(self, value):
        if value < 1 or value > 5:
            raise serializers.ValidationError('Units donated must be between 1 and 5.')
        return value
