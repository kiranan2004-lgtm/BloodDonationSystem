"""Populate clearly labelled Karnataka portfolio-demo sample data without hardcoded credentials."""
from datetime import time, timedelta
import os
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import RequesterProfile, User
from blood_banks.models import (
    BloodBank,
    BloodBankVerification,
    BloodDonationCamp,
    BloodInventoryItem,
    CampRegistration,
)
from communications.models import Conversation, DonationAppointment, DonationInvitation
from communications.services import send_chat_message
from core.constants import DEFAULT_STATE, resolve_coordinates
from donors.models import DonationRecord, DonorProfile
from requests_app.models import BloodRequest
from requests_app.services import match_donors_for_request, respond_to_request


class Command(BaseCommand):
    help = 'Seed clearly labelled portfolio-demo sample data (reads passwords from environment variables only).'

    @transaction.atomic
    def handle(self, *args, **options):
        demo_password = os.getenv('LIFELINK_DEMO_PASSWORD', '').strip()
        if not demo_password:
            raise CommandError(
                'LIFELINK_DEMO_PASSWORD environment variable is required to run seed_demo_data. '
                'Set it in your Render dashboard or local shell without storing it in source code.'
            )

        admin_password = os.getenv('LIFELINK_DEMO_ADMIN_PASSWORD', '').strip()
        admin_user = None
        if admin_password:
            admin_user, created = User.objects.update_or_create(
                email='demo.admin@lifelink-demo.example',
                defaults={
                    'full_name': 'Demo Platform Reviewer [Sample]',
                    'role': User.Role.ADMIN,
                    'state': DEFAULT_STATE,
                    'district': 'Bengaluru Urban',
                    'city': 'Bengaluru',
                    'locality': 'Shivajinagar',
                    'is_staff': True,
                    'is_superuser': False,
                },
            )
            admin_user.set_password(admin_password)
            admin_user.save()

        req_specs = [
            ('demo.requester@lifelink-demo.example', 'Ananya Demo Requester', 'Bengaluru Urban', 'Bengaluru', 'Indiranagar'),
            ('demo.requester2@lifelink-demo.example', 'Rohan Demo Requester', 'Mysuru', 'Mysuru', 'Kuvempunagar'),
        ]
        requesters = []
        for email, full_name, district, city, locality in req_specs:
            user_obj, _ = User.objects.update_or_create(
                email=email,
                defaults={
                    'full_name': full_name,
                    'role': User.Role.REQUESTER,
                    'state': DEFAULT_STATE,
                    'district': district,
                    'city': city,
                    'locality': locality,
                },
            )
            user_obj.set_password(demo_password)
            user_obj.save()
            RequesterProfile.objects.get_or_create(user=user_obj)
            requesters.append(user_obj)

        donor_specs = [
            ('demo.donor@lifelink-demo.example', 'Aarav Demo Donor', 'O+', 'Bengaluru Urban', 'Bengaluru', 'Indiranagar', 12.9784, 77.6408, True, 'VERIFIED'),
            ('demo.donor.koramangala@lifelink-demo.example', 'Priya Demo Donor', 'O+', 'Bengaluru Urban', 'Bengaluru', 'Koramangala', 12.9352, 77.6245, True, 'VERIFIED'),
            ('demo.donor.whitefield@lifelink-demo.example', 'Kabir Demo Donor', 'B+', 'Bengaluru Urban', 'Bengaluru', 'Whitefield', 12.9698, 77.7500, True, 'VERIFIED'),
            ('demo.donor.mysuru@lifelink-demo.example', 'Sneha Demo Donor', 'A+', 'Mysuru', 'Mysuru', 'Kuvempunagar', 12.2881, 76.6258, True, 'VERIFIED'),
            ('demo.donor.ramanagara@lifelink-demo.example', 'Meera Demo Donor', 'O+', 'Ramanagara', 'Ramanagara', 'Ijoor', 12.7209, 77.2799, True, 'VERIFIED'),
        ]
        donors = []
        for email, full_name, bg, district, city, locality, lat, lon, available, v_status in donor_specs:
            user_obj, _ = User.objects.update_or_create(
                email=email,
                defaults={
                    'full_name': full_name,
                    'role': User.Role.DONOR,
                    'state': DEFAULT_STATE,
                    'district': district,
                    'city': city,
                    'locality': locality,
                },
            )
            user_obj.set_password(demo_password)
            user_obj.save()
            profile, _ = DonorProfile.objects.update_or_create(
                user=user_obj,
                defaults={
                    'blood_group': bg,
                    'state': DEFAULT_STATE,
                    'district': district,
                    'city': city,
                    'locality': locality,
                    'latitude': lat,
                    'longitude': lon,
                    'preferred_contact_method': DonorProfile.ContactMethod.IN_APP,
                    'is_available': available,
                    'notifications_enabled': True,
                    'consent_to_requests': True,
                    'location_discovery_enabled': True,
                    'consent_updated_at': timezone.now(),
                    'verification_status': v_status,
                    'verified_by': admin_user,
                    'verified_at': timezone.now(),
                },
            )
            donors.append(profile)

        bank_owner, _ = User.objects.update_or_create(
            email='demo.bloodbank@lifelink-demo.example',
            defaults={
                'full_name': 'Bengaluru Demo Blood Centre Coordinator',
                'role': User.Role.BLOOD_BANK,
                'state': DEFAULT_STATE,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'locality': 'Fort / City Market',
            },
        )
        bank_owner.set_password(demo_password)
        bank_owner.save()

        bank_specs = [
            (
                bank_owner,
                'Bengaluru Central Demo Blood Centre (Sample)',
                'DEMO-KA-BB-001',
                'Demo Licensing Authority (Sample Only)',
                'Bengaluru Urban',
                'Bengaluru',
                'Fort / City Market',
                'Sample Medical Campus, Bengaluru 560002 (Portfolio Demo Only)',
                12.9634,
                77.5736,
                '+91-80-0000-0101 (Demo)',
            ),
            (
                None,
                'Mysuru District Demo Blood Centre (Sample)',
                'DEMO-KA-BB-002',
                'Demo Licensing Authority (Sample Only)',
                'Mysuru',
                'Mysuru',
                'Agrahara',
                'Sample Hospital Campus, Mysuru 570004 (Portfolio Demo Only)',
                12.2995,
                76.6545,
                '+91-821-000-0202 (Demo)',
            ),
        ]
        banks = []
        for owner, name, reg_no, auth, district, city, locality, addr, lat, lon, phone in bank_specs:
            bb, _ = BloodBank.objects.update_or_create(
                registration_number=reg_no,
                defaults={
                    'owner': owner,
                    'name': name,
                    'license_authority': auth,
                    'state': DEFAULT_STATE,
                    'district': district,
                    'city': city,
                    'locality': locality,
                    'address': addr,
                    'latitude': lat,
                    'longitude': lon,
                    'contact_phone': phone,
                    'contact_email': owner.email if owner else 'info@lifelink-demo.example',
                    'working_hours': 'Mon–Sat, 9:00 AM – 6:00 PM (Demo Schedule)',
                    'services': ['Voluntary Donor Screening (Demo)', 'Sample Component Tracking'],
                    'appointment_options': ['Morning Slot (9:30 AM - 12:00 PM)', 'Afternoon Slot (2:30 PM - 5:00 PM)'],
                    'is_stock_verified': False,
                    'verification_status': BloodBank.VerificationStatus.VERIFIED,
                    'verified_by': admin_user,
                    'verified_at': timezone.now(),
                },
            )
            banks.append(bb)
            if owner:
                BloodBankVerification.objects.get_or_create(
                    blood_bank=bb,
                    registration_reference=reg_no,
                    defaults={
                        'submitted_by': owner,
                        'document_type': 'Portfolio Demo Verification Certificate (Sample)',
                        'notes': 'Sample verification record for portfolio demonstration.',
                        'status': BloodBankVerification.Status.VERIFIED,
                        'reviewed_by': admin_user,
                        'reviewed_at': timezone.now(),
                    },
                )

        today = timezone.localdate()
        if BloodRequest.objects.filter(requester=requesters[0]).count() == 0:
            coords = resolve_coordinates('Bengaluru Urban', city='Bengaluru', locality='Indiranagar')
            demo_req = BloodRequest.objects.create(
                requester=requesters[0],
                blood_group='O+',
                units_required=2,
                state=DEFAULT_STATE,
                district='Bengaluru Urban',
                city='Bengaluru',
                locality='Indiranagar',
                latitude=coords[0],
                longitude=coords[1],
                hospital_name='Sample Medical Centre, Indiranagar (Demo)',
                hospital_address='Indiranagar, Bengaluru (Portfolio Demo)',
                hospital_contact='+91-80-0000-0303 (Demo Desk)',
                contact_preference=BloodRequest.ContactPreference.IN_APP,
                required_date=today + timedelta(days=3),
                urgency=BloodRequest.Urgency.HIGH,
                description='Sample blood request for portfolio demonstration only.',
            )
            match_donors_for_request(demo_req, radius_km=25.0)
            respond_to_request(demo_req, donors[1], 'ACCEPT', message='Sample donor acceptance for demo.')

        DonationRecord.objects.get_or_create(
            donor=donors[0],
            blood_bank_name='Bengaluru Central Demo Blood Centre (Sample)',
            city='Bengaluru',
            donation_date=today - timedelta(days=110),
            defaults={'units_donated': 1, 'notes': 'Sample voluntary donation history entry (Demo).'},
        )

        inv, _ = DonationInvitation.objects.get_or_create(
            blood_bank=banks[0],
            donor=donors[0],
            defaults={
                'message': 'Sample donation invitation from Bengaluru Central Demo Blood Centre.',
                'status': DonationInvitation.Status.ACCEPTED,
                'responded_at': timezone.now(),
            },
        )
        if DonationAppointment.objects.filter(blood_bank=banks[0], donor=donors[0]).count() == 0:
            DonationAppointment.objects.create(
                blood_bank=banks[0],
                donor=donors[0],
                invitation=inv,
                proposed_datetime=timezone.now() + timedelta(days=2),
                slot_notes='Morning Demo Screening Slot',
                status=DonationAppointment.Status.CONFIRMED,
                confirmed_datetime=timezone.now() + timedelta(days=2),
                created_by=banks[0].owner,
            )

        conv, c_created = Conversation.objects.get_or_create(
            blood_bank=banks[0],
            donor=donors[0],
            requester=None,
            defaults={'subject': 'Portfolio Demo Donor Coordination'},
        )
        if c_created:
            send_chat_message(
                conv,
                banks[0].owner,
                'Welcome to the LifeLink portfolio demo! Sample messages demonstrate donor-blood bank coordination.',
            )

        if BloodInventoryItem.objects.filter(blood_bank=banks[0]).count() == 0:
            for bg, comp, units, batch, col_dt, exp_dt in [
                ('O+', BloodInventoryItem.ComponentType.PRBC, 10, 'DEMO-PRBC-01', today - timedelta(days=7), today + timedelta(days=28)),
                ('A+', BloodInventoryItem.ComponentType.WHOLE_BLOOD, 6, 'DEMO-WB-02', today - timedelta(days=4), today + timedelta(days=30)),
            ]:
                item = BloodInventoryItem.objects.create(
                    blood_bank=banks[0],
                    blood_group=bg,
                    component_type=comp,
                    units_available=units,
                    bag_batch_code=batch,
                    collected_date=col_dt,
                    expiry_date=exp_dt,
                    notes='Portfolio sample record only — NOT real hospital stock.',
                )
                item.sync_expiry_status()

        camp, _ = BloodDonationCamp.objects.get_or_create(
            blood_bank=banks[0],
            title='Indiranagar Voluntary Drive (Portfolio Demo)',
            defaults={
                'description': 'Sample blood donation camp for portfolio demonstration.',
                'state': DEFAULT_STATE,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'locality': 'Indiranagar',
                'venue': 'Indiranagar Community Hall, Bengaluru (Demo)',
                'latitude': 12.9784,
                'longitude': 77.6408,
                'camp_date': today + timedelta(days=6),
                'start_time': time(9, 30),
                'end_time': time(16, 30),
                'capacity': 80,
                'status': BloodDonationCamp.Status.UPCOMING,
            },
        )
        CampRegistration.objects.get_or_create(camp=camp, donor=donors[0])

        self.stdout.write(self.style.SUCCESS('LifeLink portfolio demo sample data seeded cleanly.'))
