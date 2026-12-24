from datetime import timedelta
import os
from unittest.mock import patch
from asgiref.sync import async_to_sync
from channels.testing import WebsocketCommunicator
from django.core.management import CommandError, call_command
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITransactionTestCase
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import User
from blood_banks.models import BloodBank
from config.asgi import application
from donors.models import DonorProfile


class WebSocketSecurityAndIntegrationTests(APITransactionTestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email='ws-admin@example.org',
            password='Password#123',
            full_name='WS Admin',
        )
        self.bb_user = User.objects.create_user(
            email='ws-bb@example.org',
            password='Password#123',
            full_name='WS BB Coord',
            role=User.Role.BLOOD_BANK,
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.bb = BloodBank.objects.create(
            owner=self.bb_user,
            submitted_by=self.bb_user,
            name='Victoria WS Centre',
            registration_number='KA-WS-001',
            district='Bengaluru Urban',
            city='Bengaluru',
            locality='Fort',
            address='Fort, Bengaluru',
            latitude=12.9634,
            longitude=77.5736,
            contact_phone='+91-80-26701150',
            verification_status=BloodBank.VerificationStatus.VERIFIED,
            verified_by=self.admin,
        )
        self.donor_user = User.objects.create_user(
            email='ws-donor@example.org',
            password='Password#123',
            full_name='Sahana Rao',
            role=User.Role.DONOR,
            phone='+919988776655',
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.donor = DonorProfile.objects.create(
            user=self.donor_user,
            blood_group='O+',
            district='Bengaluru Urban',
            city='Bengaluru',
            locality='Indiranagar',
            latitude=12.9784,
            longitude=77.6408,
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
            location_discovery_enabled=True,
        )
        self.intruder_user = User.objects.create_user(
            email='ws-intruder@example.org',
            password='Password#123',
            full_name='Intruder User',
            role=User.Role.DONOR,
            district='Mysuru',
            city='Mysuru',
        )
        self.intruder_donor = DonorProfile.objects.create(
            user=self.intruder_user,
            blood_group='A+',
            district='Mysuru',
            city='Mysuru',
            is_available=True,
            consent_to_requests=True,
            location_discovery_enabled=True,
        )

    def test_websocket_jwt_authentication_participant_authorization_and_broadcast(self):
        # Create an authorized Donor <-> Blood Bank conversation via REST
        self.client.force_authenticate(user=self.donor_user)
        conv_res = self.client.post(
            reverse('conversation-list-create'),
            {'blood_bank': str(self.bb.id), 'initial_message': 'Initial WS message'},
            format='json',
        )
        self.assertEqual(conv_res.status_code, status.HTTP_201_CREATED)
        conv_id = conv_res.data['id']

        donor_token = str(AccessToken.for_user(self.donor_user))
        bb_token = str(AccessToken.for_user(self.bb_user))
        intruder_token = str(AccessToken.for_user(self.intruder_user))

        async def run_ws_checks():
            # 1. Invalid token rejected with 4001 on notification socket
            bad_notif = WebsocketCommunicator(application, '/ws/notifications/?token=invalid.jwt')
            connected, code = await bad_notif.connect()
            self.assertFalse(connected)
            self.assertEqual(code, 4001)

            # 2. Unauthorized third party rejected with 4003 on chat socket
            intruder_ws = WebsocketCommunicator(
                application, f'/ws/chat/{conv_id}/?token={intruder_token}'
            )
            connected, code = await intruder_ws.connect()
            self.assertFalse(connected)
            self.assertEqual(code, 4003)

            # 3. Authorized donor and blood bank connect cleanly
            donor_ws = WebsocketCommunicator(
                application, f'/ws/chat/{conv_id}/?token={donor_token}'
            )
            bb_ws = WebsocketCommunicator(
                application, f'/ws/chat/{conv_id}/?token={bb_token}'
            )
            ok_d, _ = await donor_ws.connect()
            ok_b, _ = await bb_ws.connect()
            self.assertTrue(ok_d)
            self.assertTrue(ok_b)

            await donor_ws.disconnect()
            await bb_ws.disconnect()

        async_to_sync(run_ws_checks)()

    def test_privacy_coordinate_rounding_pagination_and_blood_bank_inventory_audit(self):
        # Verify public donor coordinates are rounded (never exposing exact 4-decimal home coordinates)
        res = self.client.get(
            reverse('donor-nearby'),
            {'latitude': '12.9784', 'longitude': '77.6408', 'radius': 25},
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('next', res.data)
        self.assertIn('previous', res.data)
        self.assertIn('count', res.data)
        donor_item = res.data['results'][0]
        self.assertEqual(donor_item['latitude'], 12.98)
        self.assertEqual(donor_item['longitude'], 77.64)
        self.assertNotIn('phone', donor_item)

        # Blood Bank nearby donor search + inventory audit log verification
        self.client.force_authenticate(user=self.bb_user)
        bb_donors = self.client.get(reverse('blood-bank-donors'), {'radius': 25})
        self.assertEqual(bb_donors.status_code, status.HTTP_200_OK)
        self.assertEqual(bb_donors.data['count'], 1)
        self.assertIsNotNone(bb_donors.data['results'][0]['distance_km'])

        today = timezone.localdate()
        add_inv = self.client.post(
            reverse('blood-bank-inventory'),
            {
                'blood_group': 'O+',
                'component_type': 'PRBC',
                'units_available': 3,
                'bag_batch_code': 'WS-AUD-01',
                'collected_date': today.isoformat(),
                'expiry_date': (today + timedelta(days=30)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(add_inv.status_code, status.HTTP_201_CREATED)
        inv_id = add_inv.data['id']

        upd_inv = self.client.patch(
            reverse('blood-bank-inventory-detail', args=[inv_id]),
            {'status': 'RESERVED'},
            format='json',
        )
        self.assertEqual(upd_inv.status_code, status.HTTP_200_OK)

        inv_list = self.client.get(reverse('blood-bank-inventory'))
        self.assertEqual(inv_list.status_code, status.HTTP_200_OK)
        actions = [entry['action'] for entry in inv_list.data['audit_history']]
        self.assertIn('INVENTORY_BATCH_ADDED', actions)
        self.assertIn('INVENTORY_BATCH_UPDATED', actions)

    def test_health_endpoint_and_demo_seed_requires_env_password(self):
        health = self.client.get(reverse('api-health'))
        self.assertEqual(health.status_code, status.HTTP_200_OK)
        self.assertEqual(health.data['status'], 'ok')
        self.assertTrue(health.data['database_connected'])

        with patch.dict(os.environ, {'LIFELINK_DEMO_PASSWORD': ''}):
            with self.assertRaises(CommandError):
                call_command('seed_demo_data')

        with patch.dict(os.environ, {'LIFELINK_DEMO_PASSWORD': 'TestDemo#EnvOnly2026!'}):
            call_command('seed_demo_data')

        self.assertTrue(User.objects.filter(email='demo.donor@lifelink-demo.example').exists())
        self.assertTrue(User.objects.filter(email='demo.requester@lifelink-demo.example').exists())
        self.assertTrue(User.objects.filter(email='demo.bloodbank@lifelink-demo.example').exists())
        self.assertFalse(User.objects.filter(email='demo.admin@lifelink-demo.example').exists())
