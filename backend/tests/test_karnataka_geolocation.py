from datetime import timedelta
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from blood_banks.models import BloodBank
from core.constants import KARNATAKA_DISTRICTS
from donors.models import DonorProfile
from requests_app.models import BloodRequest


class KarnatakaGeolocationAndMatchingTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email='admin-ka@example.org',
            password='Password#123',
            full_name='KA Admin',
        )
        self.requester = User.objects.create_user(
            email='req-ka@example.org',
            password='Password#123',
            full_name='Ramesh Shetty',
            role=User.Role.REQUESTER,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            locality='Indiranagar',
        )

        # Reference coords: Indiranagar (12.9784, 77.6408)
        # Donor A (~0 km): Indiranagar
        self.d_near_user = User.objects.create_user(
            email='near@example.org',
            password='Password#123',
            full_name='Donor Near',
            role=User.Role.DONOR,
            phone='+919800000001',
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.d_near = DonorProfile.objects.create(
            user=self.d_near_user,
            blood_group='O+',
            district='Bengaluru Urban',
            city='Bengaluru',
            locality='Indiranagar 100ft',
            latitude=12.9784,
            longitude=77.6408,
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
            location_discovery_enabled=True,
        )

        # Donor B (~12 km): Whitefield
        self.d_mid_user = User.objects.create_user(
            email='mid@example.org',
            password='Password#123',
            full_name='Donor Mid',
            role=User.Role.DONOR,
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.d_mid = DonorProfile.objects.create(
            user=self.d_mid_user,
            blood_group='O+',
            district='Bengaluru Urban',
            city='Bengaluru',
            locality='Whitefield',
            latitude=12.9698,
            longitude=77.7500,
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
            location_discovery_enabled=True,
        )

        # Donor C (~48 km across district boundary): Ramanagara
        self.d_cross_user = User.objects.create_user(
            email='cross@example.org',
            password='Password#123',
            full_name='Donor CrossDistrict',
            role=User.Role.DONOR,
            district='Ramanagara',
            city='Ramanagara',
        )
        self.d_cross = DonorProfile.objects.create(
            user=self.d_cross_user,
            blood_group='O+',
            district='Ramanagara',
            city='Ramanagara',
            locality='Ijoor',
            latitude=12.7209,
            longitude=77.2799,
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
            location_discovery_enabled=True,
        )

        # Donor D (~140 km): Mysuru
        self.d_mysuru_user = User.objects.create_user(
            email='mysuru@example.org',
            password='Password#123',
            full_name='Donor Mysuru',
            role=User.Role.DONOR,
            district='Mysuru',
            city='Mysuru',
        )
        self.d_mysuru = DonorProfile.objects.create(
            user=self.d_mysuru_user,
            blood_group='O+',
            district='Mysuru',
            city='Mysuru',
            locality='Kuvempunagar',
            latitude=12.2881,
            longitude=76.6258,
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
            location_discovery_enabled=True,
        )

        # Non-discoverable donor (consent=True, location_discovery_enabled=False -> MUST be excluded!)
        self.d_hidden_user = User.objects.create_user(
            email='hidden@example.org',
            password='Password#123',
            full_name='Hidden Donor',
            role=User.Role.DONOR,
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.d_hidden = DonorProfile.objects.create(
            user=self.d_hidden_user,
            blood_group='O+',
            district='Bengaluru Urban',
            city='Bengaluru',
            latitude=12.9784,
            longitude=77.6408,
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
            location_discovery_enabled=False,
        )

        # Verified vs Unverified Blood Banks
        self.bb_verified = BloodBank.objects.create(
            name='Verified Indiranagar Bank',
            registration_number='KA-TEST-V1',
            district='Bengaluru Urban',
            city='Bengaluru',
            locality='Koramangala',
            address='Koramangala, Bengaluru',
            latitude=12.9293,
            longitude=77.6213,
            contact_phone='+91-80-11112222',
            verification_status=BloodBank.VerificationStatus.VERIFIED,
            verified_by=self.admin,
        )
        self.bb_pending = BloodBank.objects.create(
            name='Unverified Pending Bank',
            registration_number='KA-TEST-P1',
            district='Bengaluru Urban',
            city='Bengaluru',
            address='Indiranagar, Bengaluru',
            latitude=12.9784,
            longitude=77.6408,
            contact_phone='+91-80-99998888',
            verification_status=BloodBank.VerificationStatus.PENDING,
        )

    def test_all_31_karnataka_districts_and_search_api(self):
        res = self.client.get(reverse('karnataka-districts'))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['state'], 'Karnataka')
        self.assertEqual(res.data['count'], 31)
        returned_names = [d['name'] for d in res.data['districts']]
        self.assertEqual(returned_names, list(KARNATAKA_DISTRICTS))

        search_res = self.client.get(reverse('karnataka-location-search'), {'district': 'Udupi', 'city': 'Manipal'})
        self.assertEqual(search_res.status_code, status.HTTP_200_OK)
        self.assertEqual(search_res.data['results'][0]['city'], 'Manipal')

        # Non-Karnataka district rejected
        bad_search = self.client.get(reverse('karnataka-location-search'), {'district': 'Mumbai'})
        self.assertEqual(bad_search.status_code, status.HTTP_400_BAD_REQUEST)

        bad_reg = self.client.post(
            reverse('auth-register'),
            {
                'full_name': 'Out of State',
                'email': 'oos@example.org',
                'password': 'StrongPassword#2026',
                'role': 'DONOR',
                'blood_group': 'O+',
                'district': 'Mumbai',
                'city': 'Mumbai',
                'consent_to_requests': True,
            },
            format='json',
        )
        self.assertEqual(bad_reg.status_code, status.HTTP_400_BAD_REQUEST)

    def test_nearby_donors_radius_filters_sorting_privacy_and_validation(self):
        url = reverse('donor-nearby')
        base = {'latitude': '12.9784', 'longitude': '77.6408', 'blood_group': 'O+'}

        # 5 km -> only Donor Near (hidden excluded!)
        r5 = self.client.get(url, {**base, 'radius': 5})
        self.assertEqual(r5.status_code, status.HTTP_200_OK)
        self.assertEqual(r5.data['count'], 1)
        self.assertEqual(r5.data['results'][0]['display_name'], 'Donor N.')
        self.assertLessEqual(r5.data['results'][0]['distance_km'], 5)
        self.assertNotIn('phone', r5.data['results'][0])
        self.assertNotIn('email', r5.data['results'][0])

        # 25 km -> Donor Near + Donor Mid sorted nearest first
        r25 = self.client.get(url, {**base, 'radius': 25})
        self.assertEqual(r25.data['count'], 2)
        self.assertLessEqual(r25.data['results'][0]['distance_km'], r25.data['results'][1]['distance_km'])

        # 50 km with nearby_districts scope -> crosses district boundary to include Ramanagara (~48 km)
        r50 = self.client.get(url, {**base, 'district': 'Bengaluru Urban', 'scope': 'nearby_districts', 'radius': 50})
        self.assertEqual(r50.data['count'], 3)
        self.assertTrue(any(d['district'] == 'Ramanagara' for d in r50.data['results']))

        # 50 km with strict_district scope -> excludes Ramanagara and keeps Bengaluru Urban only
        r50_strict = self.client.get(url, {**base, 'district': 'Bengaluru Urban', 'scope': 'strict_district', 'radius': 50})
        self.assertEqual(r50_strict.data['count'], 2)
        self.assertTrue(all(d['district'] == 'Bengaluru Urban' for d in r50_strict.data['results']))

        # 100 km -> still 3 (Mysuru is ~140 km)
        r100 = self.client.get(url, {**base, 'radius': 100})
        self.assertEqual(r100.data['count'], 3)

        # All Karnataka + farthest sort -> includes Mysuru at index 0
        r_all = self.client.get(url, {**base, 'radius': 'all', 'sort': 'farthest'})
        self.assertEqual(r_all.data['count'], 4)
        self.assertEqual(r_all.data['results'][0]['district'], 'Mysuru')

        # Invalid coords and radius rejected cleanly with HTTP 400
        self.assertEqual(self.client.get(url, {'latitude': '99.5', 'longitude': '77.6'}).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.client.get(url, {'latitude': '12.9', 'longitude': '77.6', 'radius': '-5'}).status_code, status.HTTP_400_BAD_REQUEST)

    def test_nearby_blood_banks_excludes_unverified(self):
        res = self.client.get(reverse('blood-bank-nearby'), {'latitude': '12.9784', 'longitude': '77.6408', 'radius': 25})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['count'], 1)
        self.assertEqual(res.data['results'][0]['name'], 'Verified Indiranagar Bank')
        self.assertIsNotNone(res.data['results'][0]['distance_km'])

    def test_request_expand_radius_without_duplicate_request(self):
        self.client.force_authenticate(user=self.requester)
        # Create request in Mysuru initially with tight 5km radius around distant Mysuru point or Bengaluru with 5km then expand to 100km
        create_res = self.client.post(
            reverse('blood-request-list-create'),
            {
                'blood_group': 'O+',
                'units_required': 1,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'locality': 'Indiranagar',
                'latitude': 12.9784,
                'longitude': 77.6408,
                'hospital_name': 'Manipal Hospital HAL',
                'hospital_contact': '080-25024444',
                'required_date': (timezone.localdate() + timedelta(days=1)).isoformat(),
                'urgency': 'HIGH',
                'search_radius_km': 5,
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        req_id = create_res.data['id']
        self.assertEqual(create_res.data['matched_donors_notified'], 1)

        # Expand search to 50 km -> reaches Whitefield (~12km) + Ramanagara (~48km) without creating a second request!
        expand_res = self.client.post(
            reverse('blood-request-expand-search', args=[req_id]),
            {'radius': 50},
            format='json',
        )
        self.assertEqual(expand_res.status_code, status.HTTP_200_OK)
        self.assertEqual(expand_res.data['newly_notified_count'], 2)
        self.assertEqual(BloodRequest.objects.count(), 1)
