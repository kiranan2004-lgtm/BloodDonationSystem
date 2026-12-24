from datetime import timedelta
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from blood_banks.models import BloodBank
from communications.models import Conversation, DonationAppointment, DonationInvitation
from donors.models import DonationRecord, DonorProfile
from requests_app.models import BloodRequest


class CommunicationsAndBloodBankTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email='admin@lifelink.org.in',
            password='AdminPassword#2026',
            full_name='Admin User',
        )
        self.bb_user = User.objects.create_user(
            email='bb@example.org',
            password='Password#123',
            full_name='KEM Coordinator',
            role=User.Role.BLOOD_BANK,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.blood_bank = BloodBank.objects.create(
            owner=self.bb_user,
            submitted_by=self.bb_user,
            name='Victoria Blood Centre',
            registration_number='KA-BB-TEST-01',
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            address='K.R. Market, Bengaluru',
            contact_phone='+91-80-24107000',
            verification_status=BloodBank.VerificationStatus.VERIFIED,
            verified_by=self.admin,
        )
        self.donor_user = User.objects.create_user(
            email='donor@example.org',
            password='Password#123',
            full_name='Rohan Kulkarni',
            role=User.Role.DONOR,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.donor = DonorProfile.objects.create(
            user=self.donor_user,
            blood_group='O+',
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            is_available=True,
            notifications_enabled=True,
            consent_to_requests=True,
        )
        self.other_donor_user = User.objects.create_user(
            email='intruder@example.org',
            password='Password#123',
            full_name='Intruder Donor',
            role=User.Role.DONOR,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
        )
        self.other_donor = DonorProfile.objects.create(
            user=self.other_donor_user,
            blood_group='O+',
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            is_available=False,
            notifications_enabled=False,
            consent_to_requests=False,
        )
        self.requester = User.objects.create_user(
            email='requester@example.org',
            password='Password#123',
            full_name='Neha Kapoor',
            role=User.Role.REQUESTER,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
        )

    def test_blood_bank_registration_and_verification_upload_validation(self):
        # Register new blood bank via public register endpoint
        res = self.client.post(
            reverse('auth-register'),
            {
                'full_name': 'City Blood Bank Coord',
                'email': 'citybb@example.org',
                'password': 'StrongPassword#2026',
                'role': 'BLOOD_BANK',
                'blood_bank_name': 'City Blood Bank',
                'registration_number': 'KA-BB-999',
                'district': 'Mysuru',
                'city': 'Mysuru',
                'address': 'MG Road, Mysuru',
                'contact_phone': '+91-821-2550111',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {res.data["access"]}')

        # Reject invalid file extension (.exe)
        bad_file = SimpleUploadedFile('malware.exe', b'bad', content_type='application/octet-stream')
        bad_res = self.client.post(
            reverse('blood-bank-verification'),
            {
                'document_type': 'License',
                'registration_reference': 'MH-BB-999',
                'document_file': bad_file,
            },
            format='multipart',
        )
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Accept valid PDF
        good_file = SimpleUploadedFile('license.pdf', b'%PDF-1.4 sample', content_type='application/pdf')
        ok_res = self.client.post(
            reverse('blood-bank-verification'),
            {
                'document_type': 'SBTC License',
                'registration_reference': 'MH-BB-999',
                'document_file': good_file,
            },
            format='multipart',
        )
        self.assertEqual(ok_res.status_code, status.HTTP_201_CREATED)

    def test_invitation_duplicate_prevention_and_appointment_workflow(self):
        # Blood bank sends invitation to opted-in donor
        self.client.force_authenticate(user=self.bb_user)
        inv_res = self.client.post(
            reverse('invitation-list-create'),
            {'donor': str(self.donor.id), 'message': 'Please visit for O+ voluntary donation.'},
            format='json',
        )
        self.assertEqual(inv_res.status_code, status.HTTP_201_CREATED)
        inv_id = inv_res.data['id']

        # Duplicate active invitation must be rejected
        dup_inv = self.client.post(
            reverse('invitation-list-create'),
            {'donor': str(self.donor.id), 'message': 'Duplicate ping'},
            format='json',
        )
        self.assertEqual(dup_inv.status_code, status.HTTP_400_BAD_REQUEST)

        # Non-consented donor cannot be invited
        no_consent_inv = self.client.post(
            reverse('invitation-list-create'),
            {'donor': str(self.other_donor.id), 'message': 'Should fail'},
            format='json',
        )
        self.assertEqual(no_consent_inv.status_code, status.HTTP_400_BAD_REQUEST)

        # Donor accepts invitation
        self.client.force_authenticate(user=self.donor_user)
        acc_res = self.client.post(reverse('invitation-respond', args=[inv_id]), {'decision': 'ACCEPT'}, format='json')
        self.assertEqual(acc_res.status_code, status.HTTP_200_OK)
        self.assertEqual(acc_res.data['status'], 'ACCEPTED')

        # Blood bank proposes appointment
        self.client.force_authenticate(user=self.bb_user)
        appt_res = self.client.post(
            reverse('appointment-list-create'),
            {
                'donor': str(self.donor.id),
                'invitation': inv_id,
                'proposed_datetime': (timezone.now() + timedelta(days=1)).isoformat(),
                'slot_notes': 'Room 2, Blood Centre',
            },
            format='json',
        )
        self.assertEqual(appt_res.status_code, status.HTTP_201_CREATED)
        appt_id = appt_res.data['id']

        # Donor confirms appointment
        self.client.force_authenticate(user=self.donor_user)
        conf_res = self.client.patch(
            reverse('appointment-update', args=[appt_id]),
            {'action': 'CONFIRM'},
            format='json',
        )
        self.assertEqual(conf_res.status_code, status.HTTP_200_OK)
        self.assertEqual(conf_res.data['status'], 'CONFIRMED')

        # Donor CANNOT mark appointment COMPLETED (only blood bank staff can)
        forbidden_complete = self.client.patch(
            reverse('appointment-update', args=[appt_id]),
            {'action': 'COMPLETE', 'record_donation': True},
            format='json',
        )
        self.assertEqual(forbidden_complete.status_code, status.HTTP_403_FORBIDDEN)

        # Blood bank completes appointment after screening and records donation
        self.client.force_authenticate(user=self.bb_user)
        comp_res = self.client.patch(
            reverse('appointment-update', args=[appt_id]),
            {
                'action': 'COMPLETE',
                'screening_completed_by_staff': True,
                'record_donation': True,
                'units_donated': 1,
                'outcome_notes': 'Passed haemoglobin & vitals screening; 1 unit collected.',
            },
            format='json',
        )
        self.assertEqual(comp_res.status_code, status.HTTP_200_OK)
        self.assertEqual(comp_res.data['status'], 'COMPLETED')
        self.assertEqual(DonationRecord.objects.filter(donor=self.donor).count(), 1)

    def test_authorized_messaging_and_blood_bank_request_response(self):
        # Donor starts conversation with verified blood bank
        self.client.force_authenticate(user=self.donor_user)
        conv_res = self.client.post(
            reverse('conversation-list-create'),
            {'blood_bank': str(self.blood_bank.id), 'initial_message': 'Are morning slots open?'},
            format='json',
        )
        self.assertEqual(conv_res.status_code, status.HTTP_201_CREATED)
        conv_id = conv_res.data['id']

        # Unauthorized third-party donor cannot read or send messages in this conversation
        self.client.force_authenticate(user=self.other_donor_user)
        self.assertEqual(
            self.client.get(reverse('conversation-messages', args=[conv_id])).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(reverse('conversation-messages', args=[conv_id]), {'body': 'Intrusion'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Blood bank reads conversation (marks message read) and replies
        self.client.force_authenticate(user=self.bb_user)
        msgs_res = self.client.get(reverse('conversation-messages', args=[conv_id]))
        self.assertEqual(msgs_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(msgs_res.data['messages']), 1)

        reply_res = self.client.post(
            reverse('conversation-messages', args=[conv_id]),
            {'body': 'Yes, 9:30 AM to 12:00 PM is available.'},
            format='json',
        )
        self.assertEqual(reply_res.status_code, status.HTTP_201_CREATED)

        # Blood bank responds to a Requester's BloodRequest
        req = BloodRequest.objects.create(
            requester=self.requester,
            blood_group='O+',
            units_required=2,
            state='Karnataka',
            district='Bengaluru Urban',
            city='Bengaluru',
            hospital_name='Victoria Hospital',
            hospital_contact='080-24107000',
            required_date=timezone.localdate() + timedelta(days=1),
        )
        bb_resp = self.client.post(
            reverse('blood-bank-request-respond', args=[req.id]),
            {'message': 'Please bring patient requisition slip to Counter 1 for cross-matching.'},
            format='json',
        )
        self.assertEqual(bb_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(bb_resp.data['request_status'], 'BLOOD_BANK_CONTACTED')
