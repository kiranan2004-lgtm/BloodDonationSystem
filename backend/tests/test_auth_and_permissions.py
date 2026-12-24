from django.core import mail
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import PasswordResetToken, User
from donors.models import DonorProfile


class AuthAndPermissionsTests(APITestCase):
    def test_public_admin_registration_rejected(self):
        url = reverse('auth-register')
        res = self.client.post(
            url,
            {
                'full_name': 'Rogue Admin',
                'email': 'rogue@example.org',
                'password': 'StrongPassword#2026',
                'role': 'ADMIN',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.filter(email='rogue@example.org').exists())

    def test_donor_registration_requires_explicit_consent_and_hashes_password(self):
        url = reverse('auth-register')
        # Missing consent_to_requests -> rejected
        res_fail = self.client.post(
            url,
            {
                'full_name': 'Asha Verma',
                'email': 'asha@example.org',
                'password': 'StrongPassword#2026',
                'role': 'DONOR',
                'blood_group': 'O+',
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'consent_to_requests': False,
            },
            format='json',
        )
        self.assertEqual(res_fail.status_code, status.HTTP_400_BAD_REQUEST)

        # With explicit consent, availability defaults to False unless set
        res_ok = self.client.post(
            url,
            {
                'full_name': 'Asha Verma',
                'email': 'asha@example.org',
                'password': 'StrongPassword#2026',
                'role': 'DONOR',
                'blood_group': 'O+',
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'consent_to_requests': True,
                'notifications_enabled': True,
            },
            format='json',
        )
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(email='asha@example.org')
        self.assertNotEqual(user.password, 'StrongPassword#2026')
        self.assertTrue(user.check_password('StrongPassword#2026'))
        profile = DonorProfile.objects.get(user=user)
        self.assertEqual(profile.state, 'Karnataka')
        self.assertFalse(profile.is_available)
        self.assertTrue(profile.consent_to_requests)

    def test_login_logout_refresh_and_password_reset(self):
        self.client.post(
            reverse('auth-register'),
            {
                'full_name': 'Ravi Kumar',
                'email': 'ravi@example.org',
                'password': 'StrongPassword#2026',
                'role': 'REQUESTER',
                'district': 'Mysuru',
                'city': 'Mysuru',
            },
            format='json',
        )
        login_res = self.client.post(
            reverse('auth-login'),
            {'email': 'ravi@example.org', 'password': 'StrongPassword#2026'},
            format='json',
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        access = login_res.data['access']
        refresh = login_res.data['refresh']

        # Token refresh
        refresh_res = self.client.post(reverse('auth-refresh'), {'refresh': refresh}, format='json')
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)
        new_refresh = refresh_res.data['refresh']

        # Logout blacklists refresh token
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        logout_res = self.client.post(reverse('auth-logout'), {'refresh': new_refresh}, format='json')
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        # Password reset request + confirm
        self.client.credentials()
        reset_req = self.client.post(reverse('auth-password-reset'), {'email': 'ravi@example.org'}, format='json')
        self.assertEqual(reset_req.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        token_obj = PasswordResetToken.objects.get(user__email='ravi@example.org')

        confirm_res = self.client.post(
            reverse('auth-password-reset-confirm'),
            {'token': str(token_obj.token), 'new_password': 'NewStrongPassword#99'},
            format='json',
        )
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)
        relogin = self.client.post(
            reverse('auth-login'),
            {'email': 'ravi@example.org', 'password': 'NewStrongPassword#99'},
            format='json',
        )
        self.assertEqual(relogin.status_code, status.HTTP_200_OK)

    def test_role_based_access_controls(self):
        self.client.post(
            reverse('auth-register'),
            {
                'full_name': 'Requester One',
                'email': 'req1@example.org',
                'password': 'StrongPassword#2026',
                'role': 'REQUESTER',
            },
            format='json',
        )
        login_res = self.client.post(
            reverse('auth-login'),
            {'email': 'req1@example.org', 'password': 'StrongPassword#2026'},
            format='json',
        )
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {login_res.data["access"]}')

        # Requester cannot access admin dashboard or donor profile
        self.assertEqual(self.client.get(reverse('admin-dashboard')).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(reverse('donor-me')).status_code, status.HTTP_403_FORBIDDEN)

        # Public unauthenticated user cannot access admin dashboard
        self.client.credentials()
        self.assertEqual(self.client.get(reverse('admin-dashboard')).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_public_meta_returns_real_stats(self):
        res = self.client.get(reverse('public-meta'))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('stats', res.data)
        self.assertIn('accepted_responses', res.data['stats'])
        self.assertIn('locations', res.data)
