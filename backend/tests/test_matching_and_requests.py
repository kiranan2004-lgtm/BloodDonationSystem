from datetime import timedelta
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from donors.models import DonorProfile
from notifications.models import Notification
from requests_app.models import BloodRequest, DonorResponse
from requests_app.services import match_donors_for_request


class MatchingAndRequestsTests(APITestCase):
    def setUp(self):
        self.requester = User.objects.create_user(
            email='req@example.org',
            password='Password#123',
            full_name='Meera Joshi',
            role=User.Role.REQUESTER,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            locality='Indiranagar',
        )
        # Eligible matching donor in Bengaluru
        self.donor_user_match = User.objects.create_user(
            email='match@example.org',
            password='Password#123',
            full_name='Arjun Rao',
            role=User.Role.DONOR,
            phone='+919900112233',
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            locality='Indiranagar',
        )
        self.donor_match = DonorProfile.objects.create(
            user=self.donor_user_match,
            blood_group='A+',
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            locality='Indiranagar',
            latitude=12.9784,
            longitude=77.6408,
            preferred_contact_method='PHONE',
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
            location_discovery_enabled=True,
        )
        # Unavailable donor in Bengaluru (must be excluded)
        self.donor_user_unavail = User.objects.create_user(
            email='unavail@example.org',
            password='Password#123',
            full_name='Kiran Sen',
            role=User.Role.DONOR,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.donor_unavail = DonorProfile.objects.create(
            user=self.donor_user_unavail,
            blood_group='A+',
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            is_available=False,
            notifications_enabled=True,
            consent_to_requests=True,
        )
        # Distant donor in Mangaluru, Dakshina Kannada (~350 km away; excluded from 50 km Bengaluru radius)
        self.donor_user_far = User.objects.create_user(
            email='far@example.org',
            password='Password#123',
            full_name='Deepak Raj',
            role=User.Role.DONOR,
            state='Karnataka',
            district='Dakshina Kannada',
            city='Mangaluru',
        )
        self.donor_far = DonorProfile.objects.create(
            user=self.donor_user_far,
            blood_group='A+',
            state='Karnataka',
            district='Dakshina Kannada',
            city='Mangaluru',
            latitude=12.9141,
            longitude=74.8560,
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
        )

    def test_donor_directory_hides_private_contact_details(self):
        res = self.client.get(reverse('donor-directory'), {'city': 'Bengaluru'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data['results']
        self.assertEqual(len(results), 1)
        self.assertNotIn('phone', results[0])
        self.assertNotIn('email', results[0])
        self.assertEqual(results[0]['display_name'], 'Arjun R.')

    def test_request_creation_triggers_matching_and_prevents_duplicates(self):
        self.client.force_authenticate(user=self.requester)
        payload = {
            'blood_group': 'A+',
            'units_required': 2,
            'district': 'Bengaluru Urban',
            'city': 'Bengaluru',
            'locality': 'Indiranagar',
            'hospital_name': 'CMH Hospital',
            'hospital_contact': '+91-80-25280461',
            'required_date': (timezone.localdate() + timedelta(days=1)).isoformat(),
            'urgency': 'HIGH',
            'description': 'Urgent surgery support',
        }
        res = self.client.post(reverse('blood-request-list-create'), payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['status'], 'SEARCHING')
        self.assertEqual(res.data['matched_donors_notified'], 1)
        self.assertEqual(res.data['state'], 'Karnataka')

        req_obj = BloodRequest.objects.get(id=res.data['id'])
        second_run = match_donors_for_request(req_obj)
        self.assertEqual(len(second_run), 0)
        self.assertEqual(
            Notification.objects.filter(recipient=self.donor_user_match, related_request=req_obj).count(),
            1,
        )

        dup_res = self.client.post(reverse('blood-request-list-create'), payload, format='json')
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_validation_rejects_past_date_and_invalid_units(self):
        self.client.force_authenticate(user=self.requester)
        res = self.client.post(
            reverse('blood-request-list-create'),
            {
                'blood_group': 'A+',
                'units_required': 25,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'hospital_name': 'Test Hospital',
                'hospital_contact': '1234567890',
                'required_date': (timezone.localdate() - timedelta(days=1)).isoformat(),
                'urgency': 'HIGH',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_donor_response_accept_prevents_duplicates_and_shares_consent_contact(self):
        self.client.force_authenticate(user=self.requester)
        create_res = self.client.post(
            reverse('blood-request-list-create'),
            {
                'blood_group': 'A+',
                'units_required': 1,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'hospital_name': 'Victoria Hospital',
                'hospital_contact': '+91-80-24107000',
                'required_date': (timezone.localdate() + timedelta(days=1)).isoformat(),
                'urgency': 'CRITICAL',
            },
            format='json',
        )
        req_id = create_res.data['id']

        self.client.force_authenticate(user=self.donor_user_match)
        resp = self.client.post(
            reverse('blood-request-respond', args=[req_id]),
            {'decision': 'ACCEPT', 'message': 'Can reach by 10 AM', 'share_contact': True},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['status'], 'ACCEPTED')

        resp_dup = self.client.post(
            reverse('blood-request-respond', args=[req_id]),
            {'decision': 'DECLINE'},
            format='json',
        )
        self.assertEqual(resp_dup.status_code, status.HTTP_400_BAD_REQUEST)

        self.client.force_authenticate(user=self.requester)
        detail = self.client.get(reverse('blood-request-detail', args=[req_id]))
        self.assertEqual(detail.data['status'], 'RESPONSES_RECEIVED')
        self.assertEqual(detail.data['accepted_count'], 1)
        self.assertEqual(detail.data['responses'][0]['shared_contact']['value'], '+919900112233')

    def test_cancel_and_resolve_request_notify_donor(self):
        self.client.force_authenticate(user=self.requester)
        r1 = self.client.post(
            reverse('blood-request-list-create'),
            {
                'blood_group': 'A+',
                'units_required': 1,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'hospital_name': 'Hospital A',
                'hospital_contact': '080-11111111',
                'required_date': (timezone.localdate() + timedelta(days=2)).isoformat(),
                'urgency': 'MODERATE',
            },
            format='json',
        ).data['id']

        cancel_res = self.client.post(reverse('blood-request-cancel', args=[r1]))
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel_res.data['status'], 'CANCELLED')

        r2 = self.client.post(
            reverse('blood-request-list-create'),
            {
                'blood_group': 'A+',
                'units_required': 1,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'hospital_name': 'Hospital B',
                'hospital_contact': '080-22222222',
                'required_date': (timezone.localdate() + timedelta(days=3)).isoformat(),
                'urgency': 'HIGH',
            },
            format='json',
        ).data['id']
        resolve_res = self.client.post(reverse('blood-request-resolve', args=[r2]))
        self.assertEqual(resolve_res.status_code, status.HTTP_200_OK)
        self.assertEqual(resolve_res.data['status'], 'FULFILLED')
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.donor_user_match,
                notification_type=Notification.NotificationType.REQUEST_FULFILLED,
            ).exists()
        )
