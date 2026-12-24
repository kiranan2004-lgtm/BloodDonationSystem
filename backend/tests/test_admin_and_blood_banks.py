from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from administration.models import AuditLog, Report
from blood_banks.models import BloodBank
from donors.models import DonorProfile


class AdminAndBloodBanksTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email='admin@example.org',
            password='AdminPassword#2026',
            full_name='Admin User',
        )
        self.donor_user = User.objects.create_user(
            email='donor@example.org',
            password='DonorPassword#2026',
            full_name='Sonal Kulkarni',
            role=User.Role.DONOR,
            state='Karnataka',
            district='Mysuru',
            city='Mysuru',
        )
        self.donor = DonorProfile.objects.create(
            user=self.donor_user,
            blood_group='B-',
            state='Karnataka',
            district='Mysuru',
            city='Mysuru',
            consent_to_requests=True,
        )

    def test_blood_bank_approval_and_unverified_stock_notice(self):
        self.client.force_authenticate(user=self.donor_user)
        reg_res = self.client.post(
            reverse('blood-bank-register'),
            {
                'name': 'Mysuru Civic Blood Bank',
                'registration_number': 'KA-MYS-901',
                'license_authority': 'SBTC Karnataka',
                'district': 'Mysuru',
                'city': 'Mysuru',
                'address': 'Sayyaji Rao Road, Mysuru',
                'contact_phone': '+91-821-2553000',
            },
            format='json',
        )
        self.assertEqual(reg_res.status_code, status.HTTP_201_CREATED)
        bank_id = reg_res.data['blood_bank']['id']

        # Pending blood bank should not appear in public verified list
        self.client.credentials()
        public_list = self.client.get(reverse('blood-bank-list'))
        self.assertEqual(len(public_list.data['results']), 0)

        # Admin verifies blood bank and donor
        self.client.force_authenticate(user=self.admin)
        verify_bank = self.client.patch(
            reverse('admin-blood-bank-verify', args=[bank_id]),
            {'verification_status': 'VERIFIED', 'verification_notes': 'License checked'},
            format='json',
        )
        self.assertEqual(verify_bank.status_code, status.HTTP_200_OK)
        self.assertFalse(verify_bank.data['is_stock_verified'])

        verify_donor = self.client.patch(
            reverse('admin-donor-verify', args=[self.donor.id]),
            {'verification_status': 'VERIFIED'},
            format='json',
        )
        self.assertEqual(verify_donor.status_code, status.HTTP_200_OK)
        self.assertEqual(AuditLog.objects.count(), 2)

        # Verified blood bank now visible in directory
        self.client.credentials()
        public_list_after = self.client.get(reverse('blood-bank-list'))
        self.assertEqual(len(public_list_after.data['results']), 1)

    def test_admin_suspend_user_and_handle_report(self):
        self.client.force_authenticate(user=self.donor_user)
        rep = self.client.post(
            reverse('report-create'),
            {
                'reported_user': str(self.donor_user.id),
                'reason': 'SPAM',
                'details': 'Test report flow',
            },
            format='json',
        )
        self.assertEqual(rep.status_code, status.HTTP_201_CREATED)
        report_id = rep.data['id']

        self.client.force_authenticate(user=self.admin)
        handle_res = self.client.patch(
            reverse('admin-report-handle', args=[report_id]),
            {'status': 'RESOLVED', 'resolution_notes': 'Reviewed and resolved'},
            format='json',
        )
        self.assertEqual(handle_res.status_code, status.HTTP_200_OK)
        self.assertEqual(Report.objects.get(id=report_id).status, 'RESOLVED')

        suspend_res = self.client.patch(
            reverse('admin-user-suspend', args=[self.donor_user.id]),
            {'is_suspended': True, 'suspension_reason': 'Policy violation'},
            format='json',
        )
        self.assertEqual(suspend_res.status_code, status.HTTP_200_OK)
        self.assertTrue(User.objects.get(id=self.donor_user.id).is_suspended)
