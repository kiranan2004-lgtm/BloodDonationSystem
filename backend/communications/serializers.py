from rest_framework import serializers
from .models import Conversation, DonationAppointment, DonationInvitation, Message


class DonationInvitationSerializer(serializers.ModelSerializer):
    blood_bank_name = serializers.CharField(source='blood_bank.name', read_only=True)
    blood_bank_city = serializers.CharField(source='blood_bank.city', read_only=True)
    blood_bank_verified = serializers.SerializerMethodField()
    donor_name = serializers.SerializerMethodField()
    donor_blood_group = serializers.CharField(source='donor.blood_group', read_only=True)
    donor_city = serializers.CharField(source='donor.city', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = DonationInvitation
        fields = (
            'id',
            'blood_bank',
            'blood_bank_name',
            'blood_bank_city',
            'blood_bank_verified',
            'donor',
            'donor_name',
            'donor_blood_group',
            'donor_city',
            'blood_request',
            'message',
            'status',
            'status_label',
            'responded_at',
            'created_at',
        )

    def get_blood_bank_verified(self, obj):
        return obj.blood_bank.verification_status == 'VERIFIED'

    def get_donor_name(self, obj):
        return obj.donor.anonymized_display_name


class DonationAppointmentSerializer(serializers.ModelSerializer):
    blood_bank_name = serializers.CharField(source='blood_bank.name', read_only=True)
    blood_bank_city = serializers.CharField(source='blood_bank.city', read_only=True)
    donor_name = serializers.SerializerMethodField()
    donor_blood_group = serializers.CharField(source='donor.blood_group', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = DonationAppointment
        fields = (
            'id',
            'blood_bank',
            'blood_bank_name',
            'blood_bank_city',
            'donor',
            'donor_name',
            'donor_blood_group',
            'invitation',
            'proposed_datetime',
            'confirmed_datetime',
            'slot_notes',
            'outcome_notes',
            'screening_completed_by_staff',
            'checkin_token',
            'checked_in_at',
            'status',
            'status_label',
            'created_at',
            'updated_at',
        )
        read_only_fields = (
            'id',
            'confirmed_datetime',
            'checkin_token',
            'checked_in_at',
            'status',
            'created_at',
            'updated_at',
        )

    def get_donor_name(self, obj):
        return obj.donor.anonymized_display_name


class MessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    sender_role = serializers.CharField(source='sender.role', read_only=True)

    class Meta:
        model = Message
        fields = (
            'id',
            'conversation',
            'sender',
            'sender_name',
            'sender_role',
            'body',
            'is_read',
            'read_at',
            'created_at',
        )
        read_only_fields = ('id', 'conversation', 'sender', 'is_read', 'read_at', 'created_at')

    def get_sender_name(self, obj):
        if obj.sender.role == 'BLOOD_BANK' and hasattr(obj.sender, 'blood_bank_profile'):
            return obj.sender.blood_bank_profile.name
        if obj.sender.role == 'DONOR' and hasattr(obj.sender, 'donor_profile'):
            return obj.sender.donor_profile.anonymized_display_name
        return obj.sender.full_name


class ConversationSerializer(serializers.ModelSerializer):
    blood_bank_name = serializers.CharField(source='blood_bank.name', read_only=True)
    blood_bank_city = serializers.CharField(source='blood_bank.city', read_only=True)
    partner_name = serializers.SerializerMethodField()
    partner_role = serializers.SerializerMethodField()
    donor_blood_group = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = (
            'id',
            'blood_bank',
            'blood_bank_name',
            'blood_bank_city',
            'donor',
            'donor_blood_group',
            'requester',
            'blood_request',
            'subject',
            'partner_name',
            'partner_role',
            'unread_count',
            'last_message',
            'created_at',
            'updated_at',
        )

    def get_partner_name(self, obj):
        request = self.context.get('request')
        if request and request.user.role == 'BLOOD_BANK':
            if obj.donor:
                return obj.donor.anonymized_display_name
            if obj.requester:
                return obj.requester.full_name
        return obj.blood_bank.name

    def get_partner_role(self, obj):
        request = self.context.get('request')
        if request and request.user.role == 'BLOOD_BANK':
            return 'DONOR' if obj.donor else 'REQUESTER'
        return 'BLOOD_BANK'

    def get_donor_blood_group(self, obj):
        return obj.donor.blood_group if obj.donor else None

    def get_unread_count(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return 0
        return obj.messages.filter(is_read=False).exclude(sender=request.user).count()

    def get_last_message(self, obj):
        last = obj.messages.order_by('-created_at').first()
        if not last:
            return None
        return {
            'body': last.body,
            'created_at': last.created_at,
            'sender_id': str(last.sender_id),
        }
