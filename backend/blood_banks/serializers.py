from rest_framework import serializers
from core.constants import DEFAULT_STATE, normalize_karnataka_district, resolve_coordinates
from donors.models import DonationRecord, DonorProfile
from .models import (
    BloodBank,
    BloodBankVerification,
    BloodDonationCamp,
    BloodInventoryItem,
    CampRegistration,
)


class BloodBankSerializer(serializers.ModelSerializer):
    verification_label = serializers.CharField(source='get_verification_status_display', read_only=True)
    has_messaging_account = serializers.SerializerMethodField()
    distance_km = serializers.SerializerMethodField()

    class Meta:
        model = BloodBank
        fields = (
            'id',
            'name',
            'registration_number',
            'license_authority',
            'logo_url',
            'state',
            'district',
            'city',
            'locality',
            'address',
            'latitude',
            'longitude',
            'distance_km',
            'contact_phone',
            'contact_email',
            'working_hours',
            'services',
            'appointment_options',
            'camp_announcements',
            'is_stock_verified',
            'authorized_availability_summary',
            'stock_status_note',
            'verification_status',
            'verification_label',
            'verification_notes',
            'has_messaging_account',
            'verified_at',
            'created_at',
        )
        read_only_fields = (
            'id',
            'is_stock_verified',
            'stock_status_note',
            'verification_status',
            'verification_label',
            'verification_notes',
            'verified_at',
            'created_at',
        )

    def get_has_messaging_account(self, obj):
        return bool(obj.owner_id and obj.verification_status == BloodBank.VerificationStatus.VERIFIED)

    def get_distance_km(self, obj):
        return getattr(obj, 'distance_km', None)


class BloodBankProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = BloodBank
        fields = (
            'name',
            'license_authority',
            'logo_url',
            'state',
            'district',
            'city',
            'locality',
            'address',
            'latitude',
            'longitude',
            'contact_phone',
            'contact_email',
            'working_hours',
            'services',
            'appointment_options',
            'camp_announcements',
            'authorized_availability_summary',
        )

    def validate_district(self, value):
        canonical = normalize_karnataka_district(value)
        if not canonical:
            raise serializers.ValidationError(f'"{value}" is not a supported Karnataka district.')
        return canonical

    def update(self, instance, validated_data):
        validated_data['state'] = DEFAULT_STATE
        location_changed = any(k in validated_data for k in ('district', 'city', 'locality'))
        explicit_coords = 'latitude' in validated_data or 'longitude' in validated_data
        for k, v in validated_data.items():
            setattr(instance, k, v)
        if location_changed and not explicit_coords:
            coords = resolve_coordinates(instance.district, city=instance.city, locality=instance.locality)
            if coords:
                instance.latitude, instance.longitude = coords
        instance.save()
        return instance


class BloodBankRegisterSerializer(serializers.ModelSerializer):
    state = serializers.CharField(max_length=100, required=False, default=DEFAULT_STATE)

    class Meta:
        model = BloodBank
        fields = (
            'name',
            'registration_number',
            'license_authority',
            'state',
            'district',
            'city',
            'locality',
            'address',
            'latitude',
            'longitude',
            'contact_phone',
            'contact_email',
            'working_hours',
        )

    def validate_district(self, value):
        canonical = normalize_karnataka_district(value)
        if not canonical:
            raise serializers.ValidationError(f'"{value}" is not a supported Karnataka district.')
        return canonical

    def validate(self, attrs):
        attrs['state'] = DEFAULT_STATE
        return attrs


class BloodBankVerificationSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    blood_bank_name = serializers.CharField(source='blood_bank.name', read_only=True)

    class Meta:
        model = BloodBankVerification
        fields = (
            'id',
            'blood_bank',
            'blood_bank_name',
            'document_type',
            'registration_reference',
            'document_file',
            'notes',
            'status',
            'status_label',
            'review_notes',
            'reviewed_at',
            'created_at',
        )
        read_only_fields = ('id', 'blood_bank', 'status', 'status_label', 'review_notes', 'reviewed_at', 'created_at')


class BloodInventoryItemSerializer(serializers.ModelSerializer):
    component_label = serializers.CharField(source='get_component_type_display', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = BloodInventoryItem
        fields = (
            'id',
            'blood_group',
            'component_type',
            'component_label',
            'units_available',
            'bag_batch_code',
            'collected_date',
            'expiry_date',
            'status',
            'status_label',
            'verified_by_staff',
            'notes',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'created_at', 'updated_at')

    def validate(self, attrs):
        collected = attrs.get('collected_date', getattr(self.instance, 'collected_date', None))
        expiry = attrs.get('expiry_date', getattr(self.instance, 'expiry_date', None))
        if collected and expiry and expiry < collected:
            raise serializers.ValidationError({'expiry_date': 'Expiry date cannot be earlier than collection date.'})
        return attrs


class BloodDonationCampSerializer(serializers.ModelSerializer):
    blood_bank_name = serializers.CharField(source='blood_bank.name', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    registered_count = serializers.SerializerMethodField()
    my_registration = serializers.SerializerMethodField()
    state = serializers.CharField(max_length=100, required=False, default=DEFAULT_STATE)

    class Meta:
        model = BloodDonationCamp
        fields = (
            'id',
            'blood_bank',
            'blood_bank_name',
            'title',
            'description',
            'state',
            'district',
            'city',
            'locality',
            'venue',
            'latitude',
            'longitude',
            'camp_date',
            'start_time',
            'end_time',
            'capacity',
            'status',
            'status_label',
            'registered_count',
            'my_registration',
            'created_at',
        )
        read_only_fields = ('id', 'blood_bank', 'created_at')

    def get_registered_count(self, obj):
        return obj.registrations.exclude(status=CampRegistration.Status.CANCELLED).count()

    def get_my_registration(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated and request.user.role == 'DONOR':
            donor = getattr(request.user, 'donor_profile', None)
            if donor:
                reg = obj.registrations.filter(donor=donor).first()
                if reg:
                    return {
                        'id': str(reg.id),
                        'status': reg.status,
                        'checkin_token': str(reg.checkin_token),
                        'checked_in_at': reg.checked_in_at,
                    }
        return None


class CampRegistrationSerializer(serializers.ModelSerializer):
    donor_name = serializers.SerializerMethodField()
    donor_blood_group = serializers.CharField(source='donor.blood_group', read_only=True)
    camp_title = serializers.CharField(source='camp.title', read_only=True)

    class Meta:
        model = CampRegistration
        fields = (
            'id',
            'camp',
            'camp_title',
            'donor_name',
            'donor_blood_group',
            'status',
            'checkin_token',
            'checked_in_at',
            'registered_at',
        )

    def get_donor_name(self, obj):
        return obj.donor.anonymized_display_name


class BloodBankDonorDirectorySerializer(serializers.ModelSerializer):
    display_name = serializers.SerializerMethodField()
    verification_label = serializers.CharField(source='get_verification_status_display', read_only=True)
    distance_km = serializers.SerializerMethodField()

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
            'distance_km',
            'is_available',
            'last_donation_date',
            'verification_status',
            'verification_label',
            'preferred_contact_method',
        )

    def get_display_name(self, obj):
        return obj.anonymized_display_name

    def get_distance_km(self, obj):
        return getattr(obj, 'distance_km', None)


class BloodBankRecordDonationSerializer(serializers.ModelSerializer):
    class Meta:
        model = DonationRecord
        fields = ('donor', 'blood_request', 'donation_date', 'units_donated', 'notes')
