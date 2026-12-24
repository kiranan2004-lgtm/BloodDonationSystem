"""Seed clearly labelled Karnataka-only development sample data for LifeLink."""
from datetime import time, timedelta
import os
from django.core.management.base import BaseCommand
from django.utils import timezone

from accounts.models import RequesterProfile, User
from administration.models import Report
from blood_banks.models import (
    BloodBank,
    BloodBankVerification,
    BloodDonationCamp,
    BloodInventoryItem,
    CampRegistration,
)
from communications.models import Conversation, DonationAppointment, DonationInvitation
from communications.services import send_chat_message
from core.constants import DEFAULT_STATE, normalize_karnataka_district, resolve_coordinates
from donors.models import DonationRecord, DonorProfile
from requests_app.models import BloodRequest
from requests_app.services import match_donors_for_request, respond_to_request


class Command(BaseCommand):
    help = 'Populate clearly labelled Karnataka-only development sample data for LifeLink (not for production).'

    def handle(self, *args, **options):
        dev_password = os.getenv('LIFELINK_DEV_SEED_PASSWORD', 'LifeLink@Dev2026!')

        # Normalize any legacy non-Karnataka sample rows from earlier builds so local dev DB stays 100% Karnataka
        BloodBank.objects.filter(registration_number__in=['MH-BB-2024-001', 'DL-BB-2024-009', 'TS-BB-2024-032']).delete()
        BloodDonationCamp.objects.exclude(district__in=[
            'Bagalkote', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban', 'Bidar',
            'Chamarajanagar', 'Chikkaballapura', 'Chikkamagaluru', 'Chitradurga', 'Dakshina Kannada',
            'Davanagere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri', 'Kalaburagi', 'Kodagu', 'Kolar',
            'Koppal', 'Mandya', 'Mysuru', 'Raichur', 'Ramanagara', 'Shivamogga', 'Tumakuru',
            'Udupi', 'Uttara Kannada', 'Vijayapura', 'Vijayanagara', 'Yadgir',
        ]).delete()

        admin_user, created = User.objects.update_or_create(
            email='admin@lifelink.org.in',
            defaults={
                'full_name': 'Platform Administrator',
                'role': User.Role.ADMIN,
                'state': DEFAULT_STATE,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'locality': 'Shivajinagar',
                'is_staff': True,
                'is_superuser': True,
            },
        )
        if created:
            admin_user.set_password(dev_password)
            admin_user.save()

        requester_specs = [
            ('ananya.sharma@example.org', 'Ananya Sharma', 'Bengaluru Urban', 'Bengaluru', 'Indiranagar'),
            ('rohit.verma@example.org', 'Rohit Verma', 'Mysuru', 'Mysuru', 'Kuvempunagar'),
        ]
        requesters = []
        for email, name, district, city, locality in requester_specs:
            u, created = User.objects.update_or_create(
                email=email,
                defaults={
                    'full_name': name,
                    'role': User.Role.REQUESTER,
                    'state': DEFAULT_STATE,
                    'district': district,
                    'city': city,
                    'locality': locality,
                },
            )
            if created:
                u.set_password(dev_password)
                u.save()
            RequesterProfile.objects.get_or_create(user=u)
            requesters.append(u)

        donor_specs = [
            ('aarav.patel@example.org', 'Aarav Patel', 'O+', 'Bengaluru Urban', 'Bengaluru', 'Indiranagar', 12.9784, 77.6408, True, 'VERIFIED'),
            ('priya.iyer@example.org', 'Priya Iyer', 'O+', 'Bengaluru Urban', 'Bengaluru', 'Koramangala', 12.9352, 77.6245, True, 'VERIFIED'),
            ('kabir.mehta@example.org', 'Kabir Mehta', 'B+', 'Bengaluru Urban', 'Bengaluru', 'Whitefield', 12.9698, 77.7500, True, 'VERIFIED'),
            ('sneha.nair@example.org', 'Sneha Nair', 'O-', 'Mysuru', 'Mysuru', 'Kuvempunagar', 12.2881, 76.6258, True, 'PENDING'),
            ('vikram.reddy@example.org', 'Vikram Reddy', 'AB+', 'Dakshina Kannada', 'Mangaluru', 'Surathkal', 12.9891, 74.7937, False, 'VERIFIED'),
            ('meera.das@example.org', 'Meera Das', 'O+', 'Ramanagara', 'Ramanagara', 'Ijoor', 12.7209, 77.2799, True, 'VERIFIED'),
            ('karthik.gowda@example.org', 'Karthik Gowda', 'A+', 'Dharwad', 'Hubballi', 'Vidyanagar', 15.3647, 75.1240, True, 'VERIFIED'),
        ]
        donors = []
        for email, name, bg, district, city, locality, lat, lon, available, v_status in donor_specs:
            u, created = User.objects.update_or_create(
                email=email,
                defaults={
                    'full_name': name,
                    'role': User.Role.DONOR,
                    'state': DEFAULT_STATE,
                    'district': district,
                    'city': city,
                    'locality': locality,
                },
            )
            if created:
                u.set_password(dev_password)
                u.save()
            profile, _ = DonorProfile.objects.update_or_create(
                user=u,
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
                    'verified_by': admin_user if v_status == 'VERIFIED' else None,
                    'verified_at': timezone.now() if v_status == 'VERIFIED' else None,
                },
            )
            donors.append(profile)

        bb_specs = [
            (
                'kem.bloodbank@example.org',
                'Victoria Bengaluru Blood Centre Coord',
                'Victoria & Bowring Blood Centre, Bengaluru (Dev Sample)',
                'KA-BB-2024-001',
                'Karnataka State Blood Transfusion Council',
                'Bengaluru Urban',
                'Bengaluru',
                'Fort / City Market',
                'K.R. Market, Fort, Bengaluru 560002',
                12.9634,
                77.5736,
                '+91-80-26701150',
                'VERIFIED',
                'Mon–Sat, 8:30 AM – 6:30 PM',
                ['Whole Blood Screening', 'Component Separation', 'Voluntary Donor Counselling'],
                ['Morning Slot (9:00 AM - 12:00 PM)', 'Afternoon Slot (2:00 PM - 5:00 PM)'],
            ),
            (
                'stjohn.bloodbank@example.org',
                'St. John Blood Centre Coordinator',
                'St. John Medical College Blood Bank (Dev Sample)',
                'KA-BB-2024-014',
                'Karnataka State Blood Transfusion Council',
                'Bengaluru Urban',
                'Bengaluru',
                'Koramangala',
                'Sarjapur Road, Koramangala, Bengaluru 560034',
                12.9293,
                77.6213,
                '+91-80-22065000',
                'VERIFIED',
                'Daily, 9:00 AM – 7:00 PM',
                ['Voluntary Donation', 'Apheresis Counselling', 'Cross-Matching Lab'],
                ['Morning Slot (9:30 AM - 12:30 PM)', 'Evening Slot (4:00 PM - 6:30 PM)'],
            ),
            (
                None,
                None,
                'JSS Hospital Blood Centre, Mysuru (Dev Sample)',
                'KA-BB-2024-009',
                'Karnataka SBTC',
                'Mysuru',
                'Mysuru',
                'Agrahara',
                'MG Road, Agrahara, Mysuru 570004',
                12.2995,
                76.6545,
                '+91-821-2335555',
                'VERIFIED',
                '24x7 Clinical Desk; Voluntary Donations 9:00 AM – 5:00 PM',
                ['Whole Blood', 'Platelet Apheresis', 'Donor Screening'],
                ['Scheduled Weekday Slots'],
            ),
            (
                None,
                None,
                'Wenlock District Blood Bank, Mangaluru (Dev Sample)',
                'KA-BB-2024-032',
                'Karnataka SBTC',
                'Dakshina Kannada',
                'Mangaluru',
                'Hampankatta',
                'Hampankatta, Mangaluru 575001',
                12.8698,
                74.8430,
                '+91-824-2425550',
                'PENDING',
                'Mon–Sat, 9:00 AM – 6:00 PM',
                ['Voluntary Donation'],
                ['Morning Slot'],
            ),
        ]

        blood_banks = []
        for email, owner_name, name, reg_no, auth, district, city, locality, addr, lat, lon, phone, v_status, hours, services, appts in bb_specs:
            owner_user = None
            if email:
                owner_user, u_created = User.objects.update_or_create(
                    email=email,
                    defaults={
                        'full_name': owner_name,
                        'role': User.Role.BLOOD_BANK,
                        'state': DEFAULT_STATE,
                        'district': district,
                        'city': city,
                        'locality': locality,
                    },
                )
                if u_created:
                    owner_user.set_password(dev_password)
                    owner_user.save()

            bb, _ = BloodBank.objects.update_or_create(
                registration_number=reg_no,
                defaults={
                    'owner': owner_user,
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
                    'contact_email': email or '',
                    'working_hours': hours,
                    'services': services,
                    'appointment_options': appts,
                    'verification_status': v_status,
                    'verified_by': admin_user if v_status == 'VERIFIED' else None,
                    'verified_at': timezone.now() if v_status == 'VERIFIED' else None,
                },
            )
            blood_banks.append(bb)

            if owner_user:
                BloodBankVerification.objects.get_or_create(
                    blood_bank=bb,
                    registration_reference=reg_no,
                    defaults={
                        'submitted_by': owner_user,
                        'document_type': 'KSBTC License Certificate (Dev Sample)',
                        'notes': 'Seeded verification record.',
                        'status': v_status,
                        'reviewed_by': admin_user if v_status == 'VERIFIED' else None,
                        'reviewed_at': timezone.now() if v_status == 'VERIFIED' else None,
                    },
                )

        # Refresh any legacy or expired dev sample requests into active Karnataka requests
        today = timezone.localdate()
        for existing_req in BloodRequest.objects.all():
            dirty = False
            if 'KEM' in existing_req.hospital_name or not normalize_karnataka_district(existing_req.district):
                existing_req.state = DEFAULT_STATE
                existing_req.district = 'Bengaluru Urban'
                existing_req.city = 'Bengaluru'
                existing_req.locality = 'Indiranagar'
                existing_req.hospital_name = 'CMH Hospital, Indiranagar'
                existing_req.hospital_address = 'CMH Road, Indiranagar, Bengaluru 560038'
                existing_req.hospital_contact = '+91-80-25280461 (Blood Bank Desk)'
                coords = resolve_coordinates('Bengaluru Urban', city='Bengaluru', locality='Indiranagar')
                existing_req.latitude, existing_req.longitude = coords
                dirty = True
            if existing_req.status in ('MATCHING', BloodRequest.Status.EXPIRED):
                existing_req.status = BloodRequest.Status.SEARCHING
                existing_req.required_date = today + timedelta(days=2)
                existing_req.expires_at = timezone.now() + timedelta(days=5)
                dirty = True
            if dirty:
                existing_req.save()
                match_donors_for_request(existing_req, radius_km=25.0)

        if BloodRequest.objects.count() == 0:
            req1 = BloodRequest.objects.create(
                requester=requesters[0],
                blood_group='O+',
                units_required=2,
                state=DEFAULT_STATE,
                district='Bengaluru Urban',
                city='Bengaluru',
                locality='Indiranagar',
                latitude=12.9784,
                longitude=77.6408,
                hospital_name='CMH Hospital, Indiranagar',
                hospital_address='CMH Road, Indiranagar, Bengaluru 560038',
                hospital_contact='+91-80-25280461 (Blood Bank Desk)',
                contact_preference=BloodRequest.ContactPreference.IN_APP,
                required_date=today + timedelta(days=1),
                urgency=BloodRequest.Urgency.HIGH,
                description='Scheduled surgery unit coordination (Karnataka development sample request).',
            )
            match_donors_for_request(req1, radius_km=25.0)

            req2 = BloodRequest.objects.create(
                requester=requesters[1],
                blood_group='B+',
                units_required=1,
                state=DEFAULT_STATE,
                district='Bengaluru Urban',
                city='Bengaluru',
                locality='Koramangala',
                latitude=12.9293,
                longitude=77.6213,
                hospital_name='St. John Hospital, Koramangala',
                hospital_address='Sarjapur Road, Bengaluru 560034',
                hospital_contact='+91-80-22065000 (Blood Centre)',
                contact_preference=BloodRequest.ContactPreference.IN_APP,
                required_date=today + timedelta(days=2),
                urgency=BloodRequest.Urgency.MODERATE,
                description='Thalassemia care support (Karnataka development sample request).',
            )
            match_donors_for_request(req2, radius_km=25.0)
            respond_to_request(req2, donors[2], 'ACCEPT', message='Available tomorrow morning.', share_contact=False)

            Report.objects.get_or_create(
                reporter=requesters[0],
                reported_request=req1,
                reason=Report.Reason.OTHER,
                defaults={
                    'details': 'Sample moderation test report for admin review workflow.',
                    'status': Report.Status.OPEN,
                },
            )

        DonationRecord.objects.get_or_create(
            donor=donors[0],
            blood_bank_name='Victoria & Bowring Blood Centre, Bengaluru (Dev Sample)',
            city='Bengaluru',
            donation_date=today - timedelta(days=105),
            defaults={'units_donated': 1, 'notes': 'Routine voluntary donation.'},
        )
        if not donors[0].last_donation_date:
            donors[0].last_donation_date = today - timedelta(days=105)
            donors[0].save(update_fields=['last_donation_date'])

        inv, _ = DonationInvitation.objects.get_or_create(
            blood_bank=blood_banks[0],
            donor=donors[0],
            defaults={
                'message': 'Victoria & Bowring Blood Centre invites you for a voluntary screening & donation slot.',
                'status': DonationInvitation.Status.ACCEPTED,
                'responded_at': timezone.now(),
            },
        )
        if DonationAppointment.objects.filter(blood_bank=blood_banks[0], donor=donors[0]).count() == 0:
            DonationAppointment.objects.create(
                blood_bank=blood_banks[0],
                donor=donors[0],
                invitation=inv,
                proposed_datetime=timezone.now() + timedelta(days=1, hours=3),
                slot_notes='Morning screening desk, Victoria Blood Centre',
                status=DonationAppointment.Status.CONFIRMED,
                confirmed_datetime=timezone.now() + timedelta(days=1, hours=3),
                created_by=blood_banks[0].owner,
            )

        conv, c_created = Conversation.objects.get_or_create(
            blood_bank=blood_banks[0],
            donor=donors[0],
            requester=None,
            defaults={'subject': 'Voluntary Donation Coordination — Victoria Bengaluru'},
        )
        if c_created:
            send_chat_message(
                conv,
                blood_banks[0].owner,
                'Namaste! Your screening slot in Bengaluru is confirmed. Please bring your QR check-in pass and a valid photo ID.',
            )

        if BloodInventoryItem.objects.filter(blood_bank=blood_banks[0]).count() == 0:
            items = [
                ('O+', BloodInventoryItem.ComponentType.PRBC, 14, 'KA-PRBC-101', today - timedelta(days=10), today + timedelta(days=25)),
                ('O+', BloodInventoryItem.ComponentType.PLATELETS, 4, 'KA-PLT-204', today - timedelta(days=3), today + timedelta(days=2)),
                ('A+', BloodInventoryItem.ComponentType.WHOLE_BLOOD, 9, 'KA-WB-309', today - timedelta(days=6), today + timedelta(days=29)),
                ('B+', BloodInventoryItem.ComponentType.FFP, 12, 'KA-FFP-412', today - timedelta(days=20), today + timedelta(days=180)),
            ]
            for bg, comp, units, batch, col_dt, exp_dt in items:
                obj = BloodInventoryItem.objects.create(
                    blood_bank=blood_banks[0],
                    blood_group=bg,
                    component_type=comp,
                    units_available=units,
                    bag_batch_code=batch,
                    collected_date=col_dt,
                    expiry_date=exp_dt,
                    notes='Karnataka development sample inventory batch (staff verified).',
                )
                obj.sync_expiry_status()

        camp1, _ = BloodDonationCamp.objects.get_or_create(
            blood_bank=blood_banks[0],
            title='Indiranagar Voluntary Blood Donation Camp (Dev Sample)',
            defaults={
                'description': 'Community voluntary donation drive organized by licensed Bengaluru medical staff.',
                'state': DEFAULT_STATE,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'locality': 'Indiranagar',
                'venue': 'Indiranagar Community Hall, 100 Feet Road, Bengaluru',
                'latitude': 12.9784,
                'longitude': 77.6408,
                'camp_date': today + timedelta(days=5),
                'start_time': time(9, 30),
                'end_time': time(16, 30),
                'capacity': 100,
                'status': BloodDonationCamp.Status.UPCOMING,
            },
        )
        BloodDonationCamp.objects.get_or_create(
            blood_bank=blood_banks[1],
            title='Koramangala Campus Blood Drive (Dev Sample)',
            defaults={
                'description': 'Voluntary student & community drive with licensed screening desk.',
                'state': DEFAULT_STATE,
                'district': 'Bengaluru Urban',
                'city': 'Bengaluru',
                'locality': 'Koramangala',
                'venue': 'St. John Medical College Hall, Koramangala, Bengaluru',
                'latitude': 12.9293,
                'longitude': 77.6213,
                'camp_date': today + timedelta(days=7),
                'start_time': time(10, 0),
                'end_time': time(17, 0),
                'capacity': 80,
                'status': BloodDonationCamp.Status.UPCOMING,
            },
        )
        CampRegistration.objects.get_or_create(camp=camp1, donor=donors[0])

        self.stdout.write(self.style.SUCCESS('LifeLink Karnataka-only sample data seeded successfully.'))
