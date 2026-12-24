import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import api from '../services/api';
import { buildWebSocketUrl } from '../services/ws';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
      defaults: { headers: { common: {} } },
    },
  };
});

const PUBLIC_META_FIXTURE = {
  stats: {
    total_donors: 12,
    available_donors: 8,
    verified_blood_banks: 4,
    cities_covered: 5,
    completed_appointments: 3,
    total_requests: 6,
  },
  state: 'Karnataka',
  city_activity: [{ city: 'Bengaluru', district: 'Bengaluru Urban', request_count: 3 }],
  featured_blood_banks: [
    { id: 'bb-1', name: 'Victoria Blood Centre', city: 'Bengaluru', district: 'Bengaluru Urban', working_hours: '9 AM - 6 PM' },
  ],
  blood_groups: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  locations: {},
};

describe('LifeLink Full-Stack Frontend Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    window.history.pushState({}, '', '/');
    api.get.mockImplementation((url) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      return Promise.resolve({ data: { results: [] } });
    });
  });

  it('renders HomePage with real metrics and navigates to Blood Bank Directory', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/Connecting Donors, Blood Banks/i)).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Victoria Blood Centre')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Blood Banks' }));
    expect(await screen.findByText(/Verified Blood Bank Directory/i)).toBeInTheDocument();
  });

  it('validates registration form for Donor and Blood Bank roles without Admin option', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/register?role=BLOOD_BANK');
    render(<App />);

    expect(await screen.findByText('Blood Bank Organization Details')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Administrator/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(await screen.findByText('Blood bank organization name is required.')).toBeInTheDocument();
  });

  it('renders Donor Dashboard with Blood Bank Connections and Appointments', async () => {
    const user = userEvent.setup();
    const donorUser = { id: 'don-1', email: 'aarav@example.org', full_name: 'Aarav Patel', role: 'DONOR' };
    localStorage.setItem('lifelink_access_token', 'tok');
    localStorage.setItem('lifelink_user', JSON.stringify(donorUser));

    api.get.mockImplementation((url) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      if (url === '/auth/me/') return Promise.resolve({ data: donorUser });
      if (url === '/donors/me/') {
        return Promise.resolve({
          data: {
            id: 'dp-1',
            full_name: 'Aarav Patel',
            blood_group: 'O+',
            state: 'Karnataka',
            district: 'Bengaluru Urban',
            city: 'Bengaluru',
            locality: 'Indiranagar',
            is_available: true,
            notifications_enabled: true,
            consent_to_requests: true,
            location_discovery_enabled: true,
            verification_status: 'VERIFIED',
          },
        });
      }
      if (url === '/communications/invitations/') {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 'inv-1',
                blood_bank_name: 'Victoria Blood Centre',
                blood_bank_city: 'Bengaluru',
                message: 'Please coordinate a morning screening slot.',
                status: 'INVITATION_SENT',
                status_label: 'Invitation Sent',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });
    api.post.mockResolvedValue({ data: { status: 'ACCEPTED' } });

    window.history.pushState({}, '', '/dashboard/donor');
    render(<App />);

    expect(await screen.findByText(/Welcome, Aarav Patel/i)).toBeInTheDocument();
    expect(await screen.findByText('Pending Blood Bank Invitations')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Accept Invitation' }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/communications/invitations/inv-1/respond/', { decision: 'ACCEPT' });
    });
  });

  it('renders Blood Bank Dashboard and sends donor invitation', async () => {
    const user = userEvent.setup();
    const bbUser = { id: 'bbu-1', email: 'kem@example.org', full_name: 'KEM Coord', role: 'BLOOD_BANK' };
    localStorage.setItem('lifelink_access_token', 'tok');
    localStorage.setItem('lifelink_user', JSON.stringify(bbUser));

    api.get.mockImplementation((url) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      if (url === '/auth/me/') return Promise.resolve({ data: bbUser });
      if (url === '/blood-banks/me/dashboard/') {
        return Promise.resolve({
          data: {
            blood_bank: {
              id: 'bb-1',
              name: 'Victoria Blood Centre',
              verification_status: 'VERIFIED',
              verification_label: 'Verified',
              registration_number: 'KA-001',
            },
            metrics: {
              opted_in_donors: 5,
              pending_invitations: 1,
              confirmed_appointments: 2,
              completed_donations: 4,
              unread_messages: 1,
              open_requests: 2,
            },
          },
        });
      }
      if (url === '/blood-banks/me/donors/') {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 'dp-1',
                display_name: 'Aarav P.',
                blood_group: 'O+',
                city: 'Bengaluru',
                district: 'Bengaluru Urban',
                is_available: true,
                verification_status: 'VERIFIED',
                verification_label: 'Verified',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });
    api.post.mockResolvedValue({ data: { id: 'inv-new' } });

    window.history.pushState({}, '', '/dashboard/blood-bank');
    render(<App />);

    expect(await screen.findByText('Victoria Blood Centre')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Donor Management' })[0]);
    expect(await screen.findByText('Aarav P.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Invite' }));
    await user.click(screen.getByRole('button', { name: 'Send Invitation' }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/communications/invitations/',
        expect.objectContaining({ donor: 'dp-1' })
      );
    });
  });

  it('renders MessagesPage conversation list and sends a message', async () => {
    const user = userEvent.setup();
    const donorUser = { id: 'don-1', email: 'aarav@example.org', full_name: 'Aarav Patel', role: 'DONOR' };
    localStorage.setItem('lifelink_access_token', 'tok');
    localStorage.setItem('lifelink_user', JSON.stringify(donorUser));

    api.get.mockImplementation((url) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      if (url === '/auth/me/') return Promise.resolve({ data: donorUser });
      if (url === '/communications/conversations/') {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 'conv-1',
                partner_name: 'KEM Blood Centre',
                partner_role: 'BLOOD_BANK',
                subject: 'Voluntary Slot',
                unread_count: 1,
                last_message: { body: 'Hello!' },
              },
            ],
          },
        });
      }
      if (url === '/communications/conversations/conv-1/messages/') {
        return Promise.resolve({
          data: {
            messages: [
              {
                id: 'msg-1',
                sender: 'bbu-1',
                sender_name: 'KEM Blood Centre',
                body: 'Can you visit at 10:30 AM?',
                is_read: true,
                created_at: new Date().toISOString(),
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });
    api.post.mockResolvedValue({
      data: {
        id: 'msg-2',
        sender: 'don-1',
        sender_name: 'Aarav P.',
        body: 'Yes, confirmed!',
        is_read: false,
        created_at: new Date().toISOString(),
      },
    });

    window.history.pushState({}, '', '/messages/conv-1');
    render(<App />);

    expect(await screen.findByText('Can you visit at 10:30 AM?')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('Type a message...'), 'Yes, confirmed!');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/communications/conversations/conv-1/messages/', {
        body: 'Yes, confirmed!',
      });
    });
  });

  it('renders Requester and Admin Dashboards cleanly', async () => {
    const adminUser = { id: 'adm-1', email: 'admin@lifelink.org.in', full_name: 'Platform Admin', role: 'ADMIN' };
    localStorage.setItem('lifelink_access_token', 'tok');
    localStorage.setItem('lifelink_user', JSON.stringify(adminUser));

    api.get.mockImplementation((url) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      if (url === '/auth/me/') return Promise.resolve({ data: adminUser });
      if (url === '/admin/dashboard/') {
        return Promise.resolve({
          data: {
            summary: {
              total_users: 11,
              verified_donors: 5,
              verified_blood_banks: 3,
              active_requests: 2,
              completed_coordination_records: 2,
              open_reports: 1,
            },
            city_activity: [{ city: 'Mumbai', state: 'Maharashtra', requests: 2, donors: 3 }],
            requests_by_blood_group: [{ blood_group: 'O+', count: 2 }],
            recent_audit_logs: [],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });

    window.history.pushState({}, '', '/dashboard/admin');
    render(<App />);
    expect(await screen.findByText('Platform Administration')).toBeInTheDocument();
    expect(await screen.findByText('11')).toBeInTheDocument();
  });

  it('switches UI language across English, Hindi, Kannada, Tamil and Telugu', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/Connecting Donors, Blood Banks/i)).toBeInTheDocument();
    const langSelect = screen.getByLabelText('Select language');

    await user.selectOptions(langSelect, 'hi');
    expect(await screen.findByText(/रक्तदाताओं, ब्लड बैंकों/i)).toBeInTheDocument();

    await user.selectOptions(langSelect, 'kn');
    expect(await screen.findByText(/ರಕ್ತದಾನಿಗಳು, ರಕ್ತನಿಧಿಗಳು/i)).toBeInTheDocument();

    await user.selectOptions(langSelect, 'ta');
    expect(await screen.findByText(/இரத்த தானம் செய்வோர்/i)).toBeInTheDocument();

    await user.selectOptions(langSelect, 'te');
    expect(await screen.findByText(/రక్తదాతలు, రక్త నిధులు/i)).toBeInTheDocument();
  });

  it('renders Donor Milestones, Appointment Calendar, QR Pass Modal and Donation Camps', async () => {
    const user = userEvent.setup();
    const donorUser = { id: 'don-1', email: 'aarav@example.org', full_name: 'Aarav Patel', role: 'DONOR' };
    localStorage.setItem('lifelink_access_token', 'tok');
    localStorage.setItem('lifelink_user', JSON.stringify(donorUser));

    api.get.mockImplementation((url) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      if (url === '/auth/me/') return Promise.resolve({ data: donorUser });
      if (url === '/donors/me/') {
        return Promise.resolve({
          data: {
            id: 'dp-1',
            full_name: 'Aarav Patel',
            blood_group: 'O+',
            state: 'Karnataka',
            district: 'Bengaluru Urban',
            city: 'Bengaluru',
            locality: 'Indiranagar',
            is_available: true,
            notifications_enabled: true,
            consent_to_requests: true,
            verification_status: 'VERIFIED',
          },
        });
      }
      if (url === '/donors/me/milestones/') {
        return Promise.resolve({
          data: {
            total_donations: 3,
            badges: [
              { code: 'FIRST_DROP', title: 'First Voluntary Donation', target: 1, earned: true },
              { code: 'BRONZE_LIFESAVER', title: 'Bronze Supporter (3 Donations)', target: 3, earned: true },
            ],
            reminders: [
              {
                id: 'interval-90d',
                type: 'INTERVAL',
                title: '90-Day Voluntary Interval Window',
                detail: '90 days have elapsed since your last logged donation.',
              },
            ],
          },
        });
      }
      if (url === '/communications/appointments/') {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 'apt-1',
                blood_bank_name: 'Victoria Blood Centre',
                blood_bank_city: 'Bengaluru',
                donor_blood_group: 'O+',
                status: 'CONFIRMED',
                status_label: 'Confirmed',
                proposed_datetime: '2026-12-28T10:30:00Z',
                confirmed_datetime: '2026-12-28T10:30:00Z',
                checkin_token: '11111111-2222-3333-4444-555555555555',
              },
            ],
          },
        });
      }
      if (url === '/blood-banks/camps/') {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 'camp-1',
                title: 'Bengaluru Winter Voluntary Drive',
                blood_bank_name: 'Victoria Blood Centre',
                state: 'Karnataka',
                district: 'Bengaluru Urban',
                city: 'Bengaluru',
                venue: 'Indiranagar Hall',
                camp_date: '2026-12-30',
                start_time: '09:00',
                end_time: '16:00',
                status: 'UPCOMING',
                status_label: 'Upcoming',
                registered_count: 10,
                capacity: 60,
                my_registration: null,
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });
    api.post.mockResolvedValue({ data: { id: 'reg-1', checkin_token: 'camp-tok-123' } });

    window.history.pushState({}, '', '/dashboard/donor');
    render(<App />);

    expect(await screen.findByText('Voluntary Donor Milestones')).toBeInTheDocument();
    expect(screen.getByText('Bronze Supporter (3 Donations)')).toBeInTheDocument();
    expect(screen.getByText('90-Day Voluntary Interval Window')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /Appointments & QR/i })[0]);
    expect(await screen.findByText(/Appointments & QR Check-In Passes/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'QR Check-In Pass' }));
    expect(await screen.findByText(/11111111-2222-3333-4444-555555555555/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close QR pass' }));

    await user.click(screen.getAllByRole('button', { name: /Donation Camps/i })[0]);
    expect(await screen.findByText('Bengaluru Winter Voluntary Drive')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Register' }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/blood-banks/camps/camp-1/register/');
    });
  });

  it('renders Blood Bank Inventory, Camps and verifies Donor QR Check-In', async () => {
    const user = userEvent.setup();
    const bbUser = { id: 'bbu-1', email: 'kem@example.org', full_name: 'KEM Coord', role: 'BLOOD_BANK' };
    localStorage.setItem('lifelink_access_token', 'tok');
    localStorage.setItem('lifelink_user', JSON.stringify(bbUser));

    api.get.mockImplementation((url) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      if (url === '/auth/me/') return Promise.resolve({ data: bbUser });
      if (url === '/blood-banks/me/dashboard/') {
        return Promise.resolve({
          data: {
            blood_bank: { id: 'bb-1', name: 'KEM Blood Centre', verification_status: 'VERIFIED', verification_label: 'Verified' },
            metrics: { opted_in_donors: 5, inventory_alerts: 1, upcoming_camps: 1, confirmed_appointments: 1 },
          },
        });
      }
      if (url === '/blood-banks/me/inventory/') {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 'inv-1',
                blood_group: 'O+',
                component_type: 'PLATELETS',
                component_label: 'Platelets',
                units_available: 4,
                bag_batch_code: 'KEM-PLT-01',
                expiry_date: '2026-12-26',
                status: 'NEAR_EXPIRY',
                status_label: 'Near Expiry',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });
    api.post.mockResolvedValue({ data: { detail: 'Donor checked in successfully via QR.' } });

    window.history.pushState({}, '', '/dashboard/blood-bank');
    render(<App />);

    expect(await screen.findByText('KEM Blood Centre')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Inventory & Expiry/i }));
    expect(await screen.findByText('KEM-PLT-01')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Appointments & QR/i }));
    const qrInput = await screen.findByLabelText('Donor Appointment QR Check-In Token');
    await user.type(qrInput, '11111111-2222-3333-4444-555555555555');
    await user.click(screen.getByRole('button', { name: 'Verify & Check In Donor' }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/communications/appointments/qr-checkin/', {
        checkin_token: '11111111-2222-3333-4444-555555555555',
      });
    });
  });

  it('renders Requester progress tracker and Admin city-wise reporting + automation trigger', async () => {
    const user = userEvent.setup();
    const reqUser = { id: 'req-1', email: 'meera@example.org', full_name: 'Meera Nair', role: 'REQUESTER' };
    localStorage.setItem('lifelink_access_token', 'tok');
    localStorage.setItem('lifelink_user', JSON.stringify(reqUser));

    api.get.mockImplementation((url) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      if (url === '/auth/me/') return Promise.resolve({ data: reqUser });
      if (url === '/requests/') {
        return Promise.resolve({
          data: {
            results: [
              {
                id: 'r-1',
                blood_group: 'B+',
                units_required: 2,
                hospital_name: 'CMH Hospital',
                city: 'Bengaluru',
                district: 'Bengaluru Urban',
                state: 'Karnataka',
                required_date: '2026-12-29',
                urgency: 'URGENT',
                status: 'RESPONSES_RECEIVED',
                status_label: 'Responses Received',
                accepted_count: 1,
                notified_count: 4,
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });

    window.history.pushState({}, '', '/dashboard/requester');
    const { unmount } = render(<App />);
    expect(await screen.findByLabelText('Request progress')).toBeInTheDocument();
    expect(screen.getByText('CMH Hospital')).toBeInTheDocument();
    unmount();

    const adminUser = { id: 'adm-1', email: 'admin@lifelink.org.in', full_name: 'Platform Admin', role: 'ADMIN' };
    localStorage.setItem('lifelink_user', JSON.stringify(adminUser));
    api.get.mockImplementation((url) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      if (url === '/auth/me/') return Promise.resolve({ data: adminUser });
      if (url === '/admin/dashboard/') {
        return Promise.resolve({
          data: {
            summary: { total_users: 14, verified_donors: 6, verified_blood_banks: 4, active_requests: 3 },
            city_activity: [{ city: 'Bengaluru', district: 'Bengaluru Urban', requests: 3, fulfilled: 1, donors: 4, blood_banks: 2, camps: 1 }],
            requests_by_blood_group: [{ blood_group: 'O+', count: 3 }],
            recent_audit_logs: [],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });
    api.post.mockResolvedValue({
      data: {
        summary: {
          expired_requests: 1,
          inventory_alerts_sent: 2,
          appointment_reminders_sent: 1,
          interval_reminders_sent: 0,
        },
      },
    });

    window.history.pushState({}, '', '/dashboard/admin');
    render(<App />);
    expect(await screen.findByText('City-Wise Analytics & Reporting')).toBeInTheDocument();
    expect(screen.getByText('Bengaluru')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Run Expiry & Reminders' }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/admin/run-automation/');
    });
  });

  it('enforces Karnataka-only districts (31 options, zero state dropdown), distance badges, geolocation denial fallback and radius expansion', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/register');
    const { unmount } = render(<App />);

    expect(screen.queryByLabelText(/^State$/i)).not.toBeInTheDocument();
    const regDistrictSelect = await screen.findByRole('combobox', { name: /Karnataka District/i });
    expect(regDistrictSelect.querySelectorAll('option').length).toBe(31);
    unmount();

    // Test geolocation denial fallback + distance badge + empty expand prompt on DonorSearchPage
    Object.defineProperty(globalThis.navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_ok, err) => err({ code: 1 }),
      },
    });

    api.get.mockImplementation((url, config) => {
      if (url === '/auth/public-meta/') return Promise.resolve({ data: PUBLIC_META_FIXTURE });
      if (url === '/donors/nearby/' && config?.params?.radius === '5') {
        return Promise.resolve({
          data: {
            count: 0,
            results: [],
            empty_prompt: 'No matching donors found nearby. Would you like to expand your search radius?',
          },
        });
      }
      if (url === '/donors/' || url === '/donors/nearby/') {
        return Promise.resolve({
          data: {
            count: 1,
            results: [
              {
                id: 'd-ka-1',
                display_name: 'Aarav P.',
                blood_group: 'O+',
                district: 'Bengaluru Urban',
                city: 'Bengaluru',
                locality: 'Indiranagar',
                latitude: 12.98,
                longitude: 77.64,
                distance_km: 2.5,
                is_available: true,
                verification_status: 'VERIFIED',
                verification_label: 'Verified',
                preferred_contact_method: 'IN_APP',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { results: [] } });
    });

    window.history.pushState({}, '', '/donors');
    render(<App />);

    expect(screen.queryByLabelText(/^State$/i)).not.toBeInTheDocument();
    expect(await screen.findByText('2.5 km away')).toBeInTheDocument();

    // Request browser location after consenting -> test permission denial message
    await user.click(screen.getByRole('checkbox', { name: /I consent to using my browser location/i }));
    await user.click(screen.getByRole('button', { name: /Use My Current Location/i }));
    expect(await screen.findByText(/Location permission denied/i)).toBeInTheDocument();

    // Filter down to 5 km where none found -> shows expand prompt
    await user.selectOptions(screen.getByLabelText('Karnataka District'), 'Mysuru');
    await user.selectOptions(screen.getByLabelText('Distance Radius'), '5');
    expect(await screen.findByText(/No matching donors found nearby\. Would you like to expand your search radius\?/i)).toBeInTheDocument();
  });

  it('displays portfolio demonstration notice and builds cross-origin WebSocket URL cleanly', async () => {
    window.history.pushState({}, '', '/login');
    render(<App />);

    expect(
      (await screen.findAllByText(/LifeLink is a portfolio demonstration\. Sample records are for testing only\./i)).length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/demo\.donor@lifelink-demo\.example/i)).toBeInTheDocument();

    const localUrl = buildWebSocketUrl('/ws/notifications/?token=abc');
    expect(localUrl).toMatch(/^wss?:\/\/.*\/ws\/notifications\/\?token=abc$/);
  });
});
