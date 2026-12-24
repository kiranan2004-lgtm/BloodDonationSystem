from django.conf import settings
from django.core.mail import send_mail
from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from blood_banks.models import BloodBank
from communications.models import Conversation, DonationAppointment
from core.constants import (
    BLOOD_GROUPS,
    DEFAULT_STATE,
    KARNATAKA_DISTRICTS,
    KARNATAKA_LOCATIONS,
    MEDICAL_DISCLAIMER,
    VALID_RADIUS_OPTIONS_KM,
)
from donors.models import DonationRecord, DonorProfile
from requests_app.models import BloodRequest, DonorResponse
from .models import PasswordResetToken, User
from .permissions import IsNotSuspended
from .serializers import (
    CustomTokenObtainPairSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    UserSelfUpdateSerializer,
    UserSerializer,
)


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        refresh['role'] = user.role
        refresh['full_name'] = user.full_name
        return Response(
            {
                'message': 'Registration successful.',
                'user': UserSerializer(user).data,
                'access': str(refresh.access_token),
                'refresh': str(refresh),
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    permission_classes = [permissions.AllowAny]
    serializer_class = CustomTokenObtainPairSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'


class RefreshView(TokenRefreshView):
    permission_classes = [permissions.AllowAny]


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if not refresh_token:
            return Response(
                {'detail': 'Refresh token is required to log out cleanly.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except Exception:
            return Response({'detail': 'Invalid or already expired refresh token.'}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'message': 'Logged out successfully.'}, status=status.HTTP_200_OK)


class MeView(APIView):
    permission_classes = [IsNotSuspended]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = UserSelfUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data)


class PasswordResetRequestView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].strip().lower()
        user = User.objects.filter(email=email, is_active=True, is_suspended=False).first()
        if user:
            reset_token = PasswordResetToken.objects.create(user=user)
            send_mail(
                subject='LifeLink Password Reset Request',
                message=(
                    f'Hello {user.full_name},\n\n'
                    f'Use this reset token to set a new LifeLink password: {reset_token.token}\n'
                    f'This token expires in 1 hour.\n\n'
                    f'If you did not request this, please ignore this message.'
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=True,
            )
        return Response(
            {
                'message': (
                    'If an active account exists for that email, password reset instructions '
                    'have been dispatched.'
                )
            },
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reset_obj = serializer.reset_obj
        user = reset_obj.user
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password', 'updated_at'])
        reset_obj.used_at = timezone.now()
        reset_obj.save(update_fields=['used_at'])
        return Response({'message': 'Password has been reset successfully. Please log in.'})


class PublicStatsView(APIView):
    """Real database statistics and Indian location reference data for the landing page and forms."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        total_donors = DonorProfile.objects.filter(user__is_active=True, user__is_suspended=False).count()
        available_donors = DonorProfile.objects.filter(
            user__is_active=True,
            user__is_suspended=False,
            is_available=True,
            consent_to_requests=True,
        ).count()
        verified_donors = DonorProfile.objects.filter(
            verification_status=DonorProfile.VerificationStatus.VERIFIED
        ).count()
        total_requests = BloodRequest.objects.count()
        fulfilled_requests = BloodRequest.objects.filter(status=BloodRequest.Status.FULFILLED).count()
        active_requests = BloodRequest.objects.filter(status__in=BloodRequest.ACTIVE_STATUSES).count()
        accepted_responses = DonorResponse.objects.filter(
            status=DonorResponse.ResponseStatus.ACCEPTED
        ).count()
        verified_blood_banks = BloodBank.objects.filter(
            verification_status=BloodBank.VerificationStatus.VERIFIED
        ).count()
        cities_covered = (
            DonorProfile.objects.values('city').distinct().count()
            or BloodBank.objects.values('city').distinct().count()
        )
        total_donations_logged = DonationRecord.objects.aggregate(total=Sum('units_donated'))['total'] or 0
        completed_appointments = DonationAppointment.objects.filter(
            status=DonationAppointment.Status.COMPLETED
        ).count()
        active_conversations = Conversation.objects.count()

        city_activity = list(
            BloodRequest.objects.values('city', 'state')
            .annotate(request_count=Count('id'))
            .order_by('-request_count')[:10]
        )

        featured_blood_banks = list(
            BloodBank.objects.filter(verification_status=BloodBank.VerificationStatus.VERIFIED)
            .values('id', 'name', 'city', 'state', 'working_hours', 'contact_phone')[:3]
        )

        return Response({
            'stats': {
                'total_donors': total_donors,
                'available_donors': available_donors,
                'verified_donors': verified_donors,
                'total_requests': total_requests,
                'active_requests': active_requests,
                'fulfilled_requests': fulfilled_requests,
                'accepted_responses': accepted_responses,
                'verified_blood_banks': verified_blood_banks,
                'cities_covered': cities_covered,
                'total_donations_logged': total_donations_logged,
                'completed_appointments': completed_appointments,
                'active_conversations': active_conversations,
            },
            'city_activity': city_activity,
            'featured_blood_banks': featured_blood_banks,
            'blood_groups': list(BLOOD_GROUPS),
            'state': DEFAULT_STATE,
            'districts': list(KARNATAKA_DISTRICTS),
            'radius_options_km': list(VALID_RADIUS_OPTIONS_KM),
            'locations': KARNATAKA_LOCATIONS,
            'medical_disclaimer': MEDICAL_DISCLAIMER,
        })
