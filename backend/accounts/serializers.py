from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from blood_banks.models import BloodBank
from core.constants import (
    BLOOD_GROUP_CHOICES,
    DEFAULT_STATE,
    normalize_karnataka_district,
    resolve_coordinates,
)
from donors.models import DonorProfile
from .models import PasswordResetToken, RequesterProfile, User


class RegisterSerializer(serializers.Serializer):
    """Public registration for Requesters, Donors, and Blood Banks. Admin registration is blocked."""

    ALLOWED_PUBLIC_ROLES = (
        (User.Role.REQUESTER, 'Requester'),
        (User.Role.DONOR, 'Donor'),
        (User.Role.BLOOD_BANK, 'Blood Bank'),
    )

    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, required=False)
    role = serializers.ChoiceField(choices=ALLOWED_PUBLIC_ROLES)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    state = serializers.CharField(max_length=100, required=False, allow_blank=True, default=DEFAULT_STATE)
    district = serializers.CharField(max_length=100, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    locality = serializers.CharField(max_length=150, required=False, allow_blank=True)
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, required=False, allow_null=True)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, required=False, allow_null=True)

    # Donor-specific fields
    blood_group = serializers.ChoiceField(choices=BLOOD_GROUP_CHOICES, required=False)
    preferred_contact_method = serializers.ChoiceField(
        choices=DonorProfile.ContactMethod.choices,
        required=False,
        default=DonorProfile.ContactMethod.IN_APP,
    )
    is_available = serializers.BooleanField(required=False, default=False)
    notifications_enabled = serializers.BooleanField(required=False, default=False)
    consent_to_requests = serializers.BooleanField(required=False, default=False)
    location_discovery_enabled = serializers.BooleanField(required=False, default=True)

    # Blood Bank-specific fields
    blood_bank_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    registration_number = serializers.CharField(max_length=100, required=False, allow_blank=True)
    license_authority = serializers.CharField(max_length=150, required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    contact_phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    working_hours = serializers.CharField(max_length=120, required=False, allow_blank=True)

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return normalized

    def validate_role(self, value):
        if value == User.Role.ADMIN:
            raise serializers.ValidationError('Public administrator registration is not permitted.')
        return value

    def validate(self, attrs):
        password = attrs.get('password')
        confirm = attrs.get('confirm_password')
        if confirm is not None and password != confirm:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})

        validate_password(password)

        role = attrs.get('role')
        attrs['state'] = DEFAULT_STATE
        raw_district = (attrs.get('district') or '').strip()
        if raw_district:
            canonical = normalize_karnataka_district(raw_district)
            if not canonical:
                raise serializers.ValidationError({
                    'district': f'"{raw_district}" is not a supported Karnataka district. LifeLink operates exclusively in Karnataka.'
                })
            attrs['district'] = canonical

        lat = attrs.get('latitude')
        lon = attrs.get('longitude')
        if lat is not None and (float(lat) < -90 or float(lat) > 90):
            raise serializers.ValidationError({'latitude': 'Latitude must be between -90 and 90.'})
        if lon is not None and (float(lon) < -180 or float(lon) > 180):
            raise serializers.ValidationError({'longitude': 'Longitude must be between -180 and 180.'})

        if role == User.Role.DONOR:
            required_donor_fields = ['blood_group', 'district', 'city']
            missing = {f: 'This field is required for donor registration.' for f in required_donor_fields if not attrs.get(f)}
            if missing:
                raise serializers.ValidationError(missing)
            if not attrs.get('consent_to_requests'):
                raise serializers.ValidationError({
                    'consent_to_requests': (
                        'You must explicitly acknowledge consent preferences before registering as a voluntary donor.'
                    )
                })
        elif role == User.Role.BLOOD_BANK:
            required_bb_fields = ['blood_bank_name', 'registration_number', 'district', 'city', 'address', 'contact_phone']
            missing = {f: 'This field is required for blood bank registration.' for f in required_bb_fields if not attrs.get(f)}
            if missing:
                raise serializers.ValidationError(missing)
            if BloodBank.objects.filter(registration_number__iexact=attrs['registration_number'].strip()).exists():
                raise serializers.ValidationError({'registration_number': 'A blood bank with this registration number already exists.'})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        validated_data.pop('confirm_password', None)
        validated_data['state'] = DEFAULT_STATE
        blood_group = validated_data.pop('blood_group', None)
        preferred_contact = validated_data.pop('preferred_contact_method', DonorProfile.ContactMethod.IN_APP)
        is_available = validated_data.pop('is_available', False)
        notifications_enabled = validated_data.pop('notifications_enabled', False)
        consent_to_requests = validated_data.pop('consent_to_requests', False)
        location_discovery_enabled = validated_data.pop('location_discovery_enabled', True)
        explicit_lat = validated_data.pop('latitude', None)
        explicit_lon = validated_data.pop('longitude', None)

        bb_name = validated_data.pop('blood_bank_name', '').strip()
        bb_reg = validated_data.pop('registration_number', '').strip()
        bb_auth = validated_data.pop('license_authority', '').strip()
        bb_addr = validated_data.pop('address', '').strip()
        bb_phone = validated_data.pop('contact_phone', '').strip()
        bb_hours = validated_data.pop('working_hours', '9:00 AM - 6:00 PM').strip()

        password = validated_data.pop('password')
        user = User.objects.create_user(password=password, **validated_data)

        coords = (
            (explicit_lat, explicit_lon)
            if explicit_lat is not None and explicit_lon is not None
            else resolve_coordinates(user.district, city=user.city, locality=user.locality)
        )

        if user.role == User.Role.DONOR:
            DonorProfile.objects.create(
                user=user,
                blood_group=blood_group,
                state=DEFAULT_STATE,
                district=user.district,
                city=user.city,
                locality=user.locality,
                latitude=coords[0] if coords else None,
                longitude=coords[1] if coords else None,
                preferred_contact_method=preferred_contact,
                is_available=bool(is_available),
                notifications_enabled=bool(notifications_enabled and consent_to_requests),
                consent_to_requests=bool(consent_to_requests),
                location_discovery_enabled=bool(location_discovery_enabled),
                consent_updated_at=timezone.now() if consent_to_requests else None,
            )
        elif user.role == User.Role.REQUESTER:
            RequesterProfile.objects.create(user=user)
        elif user.role == User.Role.BLOOD_BANK:
            BloodBank.objects.create(
                owner=user,
                submitted_by=user,
                name=bb_name,
                registration_number=bb_reg,
                license_authority=bb_auth,
                state=DEFAULT_STATE,
                district=user.district,
                city=user.city,
                locality=user.locality,
                address=bb_addr,
                latitude=coords[0] if coords else None,
                longitude=coords[1] if coords else None,
                contact_phone=bb_phone,
                contact_email=user.email,
                working_hours=bb_hours or '9:00 AM - 6:00 PM',
                verification_status=BloodBank.VerificationStatus.PENDING,
            )
        return user


class UserSerializer(serializers.ModelSerializer):
    """Safe user profile serializer excluding passwords and sensitive fields."""

    blood_bank_id = serializers.SerializerMethodField()
    blood_bank_verified = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            'id',
            'email',
            'full_name',
            'role',
            'state',
            'district',
            'city',
            'locality',
            'is_suspended',
            'blood_bank_id',
            'blood_bank_verified',
            'created_at',
        )
        read_only_fields = ('id', 'email', 'role', 'is_suspended', 'created_at')

    def get_blood_bank_id(self, obj):
        bb = getattr(obj, 'blood_bank_profile', None)
        return str(bb.id) if bb else None

    def get_blood_bank_verified(self, obj):
        bb = getattr(obj, 'blood_bank_profile', None)
        return bb.verification_status == 'VERIFIED' if bb else None


class UserSelfUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('full_name', 'phone', 'state', 'district', 'city', 'locality')


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['role'] = user.role
        token['full_name'] = user.full_name
        return token

    def validate(self, attrs):
        if 'email' in attrs and attrs['email']:
            attrs['email'] = attrs['email'].strip().lower()
        data = super().validate(attrs)
        if self.user.is_suspended:
            raise serializers.ValidationError({
                'detail': 'Your account has been suspended by an administrator.'
            })
        data['user'] = UserSerializer(self.user).data
        return data


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    token = serializers.UUIDField()
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        validate_password(value)
        return value

    def validate_token(self, value):
        try:
            reset_obj = PasswordResetToken.objects.select_related('user').get(token=value)
        except PasswordResetToken.DoesNotExist:
            raise serializers.ValidationError('Invalid password reset token.')
        if not reset_obj.is_valid:
            raise serializers.ValidationError('This password reset token has expired or already been used.')
        self.reset_obj = reset_obj
        return value
