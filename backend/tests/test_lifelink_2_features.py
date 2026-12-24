from datetime import time, timedelta
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from blood_banks.models import BloodBank, BloodDonationCamp, BloodInventoryItem
from communications.models import DonationAppointment
from core.automation import run_automated_reminders_and_expiry
from donors.models import DonationRecord, DonorProfile
from notifications.models import Notification
from requests_app.models import BloodRequest


class LifeLink2FeaturesTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email='admin2@lifelink.org.in',
            password='AdminPassword#2026',
            full_name='Admin Two',
        )
        self.bb_user = User.objects.create_user(
            email='bb2@example.org',
            password='Password#123',
            full_name='BB Coordinator',
            role=User.Role.BLOOD_BANK,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.blood_bank = BloodBank.objects.create(
            owner=self.bb_user,
            name='Metro Blood Centre',
            registration_number='KA-BB-200',
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            address='Jayanagar, Bengaluru',
            contact_phone='+91-80-24100000',
            verification_status=BloodBank.VerificationStatus.VERIFIED,
            verified_by=self.admin,
        )
        self.donor_user = User.objects.create_user(
            email='donor2@example.org',
            password='Password#123',
            full_name='Aditi Kulkarni',
            role=User.Role.DONOR,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.donor = DonorProfile.objects.create(
            user=self.donor_user,
            blood_group='A+',
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
            last_donation_date=timezone.localdate() - timedelta(days=95),
        )
        self.requester = User.objects.create_user(
            email='req2@example.org',
            password='Password#123',
            full_name='Suresh Iyer',
            role=User.Role.REQUESTER,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
        )

    def test_inventory_component_tracking_and_expiry_status(self):
        self.client.force_authenticate(user=self.bb_user)
        today = timezone.localdate()
        res = self.client.post(
            reverse('blood-bank-inventory'),
            {
                'blood_group': 'O+',
                'component_type': 'PLATELETS',
                'units_available': 5,
                'bag_batch_code': 'PLT-991',
                'collected_date': (today - timedelta(days=2)).isoformat(),
                'expiry_date': (today + timedelta(days=3)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['status'], 'NEAR_EXPIRY')

        # Expired batch auto-syncs
        res_exp = self.client.post(
            reverse('blood-bank-inventory'),
            {
                'blood_group': 'A+',
                'component_type': 'PRBC',
                'units_available': 2,
                'bag_batch_code': 'PRBC-111',
                'collected_date': (today - timedelta(days=40)).isoformat(),
                'expiry_date': (today - timedelta(days=1)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(res_exp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_exp.data['status'], 'EXPIRED')

    def test_donation_camp_creation_donor_registration_and_qr_checkin(self):
        self.client.force_authenticate(user=self.bb_user)
        camp_res = self.client.post(
            reverse('blood-bank-camps'),
            {
                'title': 'Jayanagar Community Blood Drive',
                'description': 'Voluntary camp',
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'venue': 'Jayanagar Civic Hall',
                'camp_date': (timezone.localdate() + timedelta(days=4)).isoformat(),
                'start_time': '09:00:00',
                'end_time': '16:00:00',
                'capacity': 50,
            },
            format='json',
        )
        self.assertEqual(camp_res.status_code, status.HTTP_201_CREATED)
        camp_id = camp_res.data['id']

        # Donor registers for camp and receives checkin_token
        self.client.force_authenticate(user=self.donor_user)
        reg_res = self.client.post(reverse('camp-register', args=[camp_id]))
        self.assertEqual(reg_res.status_code, status.HTTP_201_CREATED)
        token = reg_res.data['checkin_token']

        # Duplicate registration rejected
        dup_res = self.client.post(reverse('camp-register', args=[camp_id]))
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Blood Bank checks donor in with QR token
        self.client.force_authenticate(user=self.bb_user)
        checkin_res = self.client.post(
            reverse('blood-bank-camp-qr-checkin'),
            {'checkin_token': str(token)},
            format='json',
        )
        self.assertEqual(checkin_res.status_code, status.HTTP_200_OK)
        self.assertEqual(checkin_res.data['status'], 'ATTENDED')

    def test_appointment_decline_and_qr_checkin_workflows(self):
        self.client.force_authenticate(user=self.bb_user)
        appt1 = self.client.post(
            reverse('appointment-list-create'),
            {
                'donor': str(self.donor.id),
                'proposed_datetime': (timezone.now() + timedelta(hours=12)).isoformat(),
                'slot_notes': 'Slot A',
            },
            format='json',
        ).data

        # Donor declines appt1
        self.client.force_authenticate(user=self.donor_user)
        dec_res = self.client.patch(
            reverse('appointment-update', args=[appt1['id']]),
            {'action': 'DECLINE'},
            format='json',
        )
        self.assertEqual(dec_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dec_res.data['status'], 'DECLINED')

        # Second appointment checked in via QR token by Blood Bank staff
        self.client.force_authenticate(user=self.bb_user)
        appt2 = self.client.post(
            reverse('appointment-list-create'),
            {
                'donor': str(self.donor.id),
                'proposed_datetime': (timezone.now() + timedelta(hours=6)).isoformat(),
                'slot_notes': 'Slot B',
            },
            format='json',
        ).data

        qr_res = self.client.post(
            reverse('appointment-qr-checkin'),
            {'checkin_token': str(appt2['checkin_token'])},
            format='json',
        )
        self.assertEqual(qr_res.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(qr_res.data['checked_in_at'])
        self.assertEqual(qr_res.data['status'], 'CONFIRMED')

        # Donor cannot access Blood Bank QR check-in endpoint
        self.client.force_authenticate(user=self.donor_user)
        self.assertEqual(
            self.client.post(
                reverse('appointment-qr-checkin'),
                {'checkin_token': str(appt2['checkin_token'])},
                format='json',
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_donor_milestones_and_automated_expiry_reminders(self):
        DonationRecord.objects.create(
            donor=self.donor,
            blood_bank_name='Metro Blood Centre',
            city='Bengaluru',
            donation_date=timezone.localdate() - timedelta(days=95),
            units_donated=1,
        )
        self.client.force_authenticate(user=self.donor_user)
        m_res = self.client.get(reverse('donor-milestones'))
        self.assertEqual(m_res.status_code, status.HTTP_200_OK)
        self.assertEqual(m_res.data['total_donations'], 1)
        self.assertTrue(m_res.data['badges'][0]['earned'])

        # Create a stale request, near-expiry inventory item, and upcoming appointment for automation
        stale_req = BloodRequest.objects.create(
            requester=self.requester,
            blood_group='B+',
            units_required=1,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            hospital_name='Victoria Hospital',
            hospital_contact='080-24107000',
            required_date=timezone.localdate() + timedelta(days=1),
            expires_at=timezone.now() - timedelta(hours=1),
        )
        BloodInventoryItem.objects.create(
            blood_bank=self.blood_bank,
            blood_group='O-',
            component_type='PLATELETS',
            units_available=3,
            bag_batch_code='AUTO-PLT-1',
            collected_date=timezone.localdate() - timedelta(days=2),
            expiry_date=timezone.localdate() + timedelta(days=2),
        )
        DonationAppointment.objects.create(
            blood_bank=self.blood_bank,
            donor=self.donor,
            proposed_datetime=timezone.now() + timedelta(hours=10),
            status=DonationAppointment.Status.CONFIRMED,
        )

        summary = run_automated_reminders_and_expiry()
        self.assertEqual(summary['expired_requests'], 1)
        self.assertEqual(summary['inventory_alerts_sent'], 1)
        self.assertEqual(summary['appointment_reminders_sent'], 1)
        self.assertEqual(summary['interval_reminders_sent'], 1)

        stale_req.refresh_from_db()
        self.assertEqual(stale_req.status, BloodRequest.Status.EXPIRED)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.requester,
                notification_type=Notification.NotificationType.REQUEST_EXPIRED,
            ).exists()
        )
