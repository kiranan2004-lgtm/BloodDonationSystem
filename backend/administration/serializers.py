from rest_framework import serializers
from accounts.models import User
from donors.models import DonorProfile
from .models import AuditLog, Report


class AdminUserSerializer(serializers.ModelSerializer):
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
            'is_active',
            'is_suspended',
            'suspension_reason',
            'created_at',
        )


class AdminDonorSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source='user.full_name', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    is_suspended = serializers.BooleanField(source='user.is_suspended', read_only=True)

    class Meta:
        model = DonorProfile
        fields = (
            'id',
            'user_id',
            'full_name',
            'email',
            'blood_group',
            'state',
            'district',
            'city',
            'is_available',
            'notifications_enabled',
            'consent_to_requests',
            'verification_status',
            'verification_notes',
            'verified_at',
            'is_suspended',
            'created_at',
        )


class ReportCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ('id', 'reported_user', 'reported_request', 'reason', 'details', 'status', 'created_at')
        read_only_fields = ('id', 'status', 'created_at')

    def validate(self, attrs):
        if not attrs.get('reported_user') and not attrs.get('reported_request'):
            raise serializers.ValidationError('Specify either a reported user or a reported request.')
        return attrs


class AdminReportSerializer(serializers.ModelSerializer):
    reporter_email = serializers.EmailField(source='reporter.email', read_only=True)
    reported_user_email = serializers.EmailField(source='reported_user.email', read_only=True)

    class Meta:
        model = Report
        fields = (
            'id',
            'reporter_email',
            'reported_user',
            'reported_user_email',
            'reported_request',
            'reason',
            'details',
            'status',
            'resolution_notes',
            'handled_at',
            'created_at',
        )


class AuditLogSerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source='actor.email', read_only=True)

    class Meta:
        model = AuditLog
        fields = ('id', 'actor_email', 'action', 'target_type', 'target_id', 'details', 'created_at')
