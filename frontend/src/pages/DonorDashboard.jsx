import { useCallback, useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  Building2,
  Calendar,
  CheckSquare,
  ClipboardList,
  Clock,
  HeartHandshake,
  History,
  LayoutDashboard,
  Mail,
  MessageSquare,
  QrCode,
  Search,
  Tent,
  UserCog,
} from 'lucide-react';
import api, { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useLocations } from '../hooks/useLocations';
import { BLOOD_GROUPS } from '../utils/locations';
import Sidebar from '../components/Sidebar';
import RequestCard from '../components/RequestCard';
import BloodBankCard from '../components/BloodBankCard';
import AppointmentCard from '../components/AppointmentCard';
import AppointmentCalendar from '../components/AppointmentCalendar';
import AppointmentQRModal from '../components/AppointmentQRModal';
import StatusBadge from '../components/StatusBadge';
import BloodGroupBadge from '../components/BloodGroupBadge';
import NotificationPanel from '../components/NotificationPanel';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';

export default function DonorDashboard() {
  const { unreadCount, unreadMessagesCount, showToast } = useAuth();
  const { t } = useLanguage();
  const { districts, getCities, getCoordinates } = useLocations();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview');
  const [profile, setProfile] = useState(null);
  const [milestones, setMilestones] = useState(null);
  const [matchingRequests, setMatchingRequests] = useState([]);
  const [allOpenRequests, setAllOpenRequests] = useState([]);
  const [responses, setResponses] = useState([]);
  const [donations, setDonations] = useState([]);
  const [bloodBanks, setBloodBanks] = useState([]);
  const [camps, setCamps] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchBg, setSearchBg] = useState('');
  const [searchCity, setSearchCity] = useState('');
  const [shareContactOnAccept, setShareContactOnAccept] = useState(false);

  const [apptBank, setApptBank] = useState(null);
  const [apptDatetime, setApptDatetime] = useState('');
  const [apptNotes, setApptNotes] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDatetime, setRescheduleDatetime] = useState('');
  const [campQrModal, setCampQrModal] = useState(null);

  const [donationForm, setDonationForm] = useState({
    blood_bank_name: '',
    city: '',
    donation_date: new Date().toISOString().split('T')[0],
    units_donated: 1,
    notes: '',
  });
  const formId = useId();

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [profRes, mileRes, matchRes, allRes, respRes, donRes, bbRes, campRes, invRes, apptRes] = await Promise.all([
        api.get('/donors/me/'),
        api.get('/donors/me/milestones/'),
        api.get('/requests/', { params: { matching_only: true } }),
        api.get('/requests/'),
        api.get('/donor/responses/'),
        api.get('/donors/donations/'),
        api.get('/blood-banks/'),
        api.get('/blood-banks/camps/'),
        api.get('/communications/invitations/'),
        api.get('/communications/appointments/'),
      ]);
      setProfile(profRes.data);
      setMilestones(mileRes.data);
      setMatchingRequests(matchRes.data.results || matchRes.data || []);
      setAllOpenRequests(allRes.data.results || allRes.data || []);
      setResponses(respRes.data.results || respRes.data || []);
      setDonations(donRes.data.results || donRes.data || []);
      setBloodBanks(bbRes.data.results || bbRes.data || []);
      setCamps(campRes.data.results || campRes.data || []);
      setInvitations(invRes.data.results || []);
      setAppointments(apptRes.data.results || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load donor dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleToggleAvailability = async (field, value) => {
    try {
      const res = await api.patch('/donors/availability/', { [field]: value });
      setProfile(res.data);
      showToast('Preferences updated.', 'success');
    } catch (err) {
      setError(extractApiError(err, 'Could not update availability preferences.'));
    }
  };

  const handleRespond = async (req, decision) => {
    try {
      await api.post(`/requests/${req.id}/respond/`, {
        decision,
        share_contact: decision === 'ACCEPT' ? shareContactOnAccept : false,
      });
      showToast(
        decision === 'ACCEPT' ? 'Accepted! Coordinate screening with the hospital blood bank.' : 'Request declined.',
        decision === 'ACCEPT' ? 'success' : 'info'
      );
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Failed to submit response.'));
    }
  };

  const handleInvitationRespond = async (inv, decision) => {
    try {
      await api.post(`/communications/invitations/${inv.id}/respond/`, { decision });
      showToast(
        decision === 'ACCEPT' ? 'Invitation accepted! Message the blood bank or schedule a slot.' : 'Invitation declined.',
        decision === 'ACCEPT' ? 'success' : 'info'
      );
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not respond to invitation.'));
    }
  };

  const handleContactBloodBank = async (bank) => {
    try {
      const res = await api.post('/communications/conversations/', {
        blood_bank: bank.id,
        subject: `Voluntary Donor Connection — ${bank.name}`,
      });
      navigate(`/messages/${res.data.id}`);
    } catch (err) {
      setError(extractApiError(err, 'Unable to open conversation with blood bank.'));
    }
  };

  const handleRequestAppointment = async (e) => {
    e.preventDefault();
    if (!apptBank) return;
    try {
      await api.post('/communications/appointments/', {
        blood_bank: apptBank.id,
        proposed_datetime: new Date(apptDatetime).toISOString(),
        slot_notes: apptNotes,
      });
      showToast(`Appointment requested with ${apptBank.name}.`, 'success');
      setApptBank(null);
      setApptDatetime('');
      setApptNotes('');
      setActiveTab('appointments');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not request appointment.'));
    }
  };

  const handleAppointmentAction = async (appt, action, extra = {}) => {
    try {
      await api.patch(`/communications/appointments/${appt.id}/`, { action, ...extra });
      showToast(`Appointment updated (${action.toLowerCase()}).`, 'success');
      setRescheduleTarget(null);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not update appointment.'));
    }
  };

  const handleCampRegister = async (camp) => {
    try {
      await api.post(`/blood-banks/camps/${camp.id}/register/`);
      showToast(`Registered for ${camp.title}!`, 'success');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not register for camp.'));
    }
  };

  const handleCampCancel = async (camp) => {
    try {
      await api.post(`/blood-banks/camps/${camp.id}/cancel/`);
      showToast('Camp registration cancelled.', 'info');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not cancel camp registration.'));
    }
  };

  const handleReportRequest = async (req) => {
    try {
      await api.post('/reports/', {
        reported_request: req.id,
        reason: 'FAKE_REQUEST',
        details: 'Reported from Donor Dashboard for admin review.',
      });
      showToast('Request reported to administrators.', 'info');
    } catch (err) {
      setError(extractApiError(err, 'Failed to submit report.'));
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      const coords = getCoordinates(profile.district, profile.city);
      const res = await api.patch('/donors/me/', {
        full_name: profile.full_name,
        phone: profile.phone,
        blood_group: profile.blood_group,
        district: profile.district,
        city: profile.city,
        locality: profile.locality || '',
        latitude: coords?.[0],
        longitude: coords?.[1],
        preferred_contact_method: profile.preferred_contact_method,
        consent_to_requests: profile.consent_to_requests,
        notifications_enabled: profile.notifications_enabled,
        location_discovery_enabled: profile.location_discovery_enabled,
      });
      setProfile(res.data);
      showToast('Donor profile updated.', 'success');
    } catch (err) {
      setError(extractApiError(err, 'Failed to update profile.'));
    }
  };

  const handleAddDonation = async (e) => {
    e.preventDefault();
    try {
      await api.post('/donors/donations/', {
        ...donationForm,
        units_donated: Number(donationForm.units_donated),
      });
      showToast('Donation record logged.', 'success');
      setDonationForm({
        blood_bank_name: '',
        city: '',
        donation_date: new Date().toISOString().split('T')[0],
        units_donated: 1,
        notes: '',
      });
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not add donation record.'));
    }
  };

  const filteredOpenRequests = allOpenRequests.filter((r) => {
    if (searchBg && r.blood_group !== searchBg) return false;
    if (searchCity.trim() && !r.city.toLowerCase().includes(searchCity.trim().toLowerCase())) return false;
    return true;
  });

  const pendingInvitations = invitations.filter((i) => i.status === 'INVITATION_SENT');
  const upcomingAppointments = appointments.filter((a) => ['PROPOSED', 'CONFIRMED', 'RESCHEDULED'].includes(a.status));

  const completionScore = profile
    ? [profile.full_name, profile.blood_group, profile.district, profile.city, profile.consent_to_requests, profile.verification_status === 'VERIFIED'].filter(Boolean).length
    : 0;
  const completionPct = Math.round((completionScore / 6) * 100);

  const sidebarItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'connections', label: 'Blood Bank Connections', icon: Building2, badge: pendingInvitations.length },
    { id: 'appointments', label: 'Appointments & QR', icon: Calendar, badge: upcomingAppointments.length },
    { id: 'camps', label: 'Donation Camps', icon: Tent, badge: camps.length },
    { id: 'matching', label: 'Matching Requests', icon: ClipboardList, badge: matchingRequests.length },
    { id: 'search', label: 'Browse All Requests', icon: Search },
    { id: 'responses', label: 'My Responses', icon: CheckSquare },
    { id: 'donations', label: 'History & Milestones', icon: History },
    { id: 'profile', label: 'Availability & Profile', icon: UserCog },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
  ];

  const cities = profile ? getCities(profile.district) : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col lg:flex-row gap-6">
      <Sidebar items={sidebarItems} activeTab={activeTab} onSelectTab={setActiveTab} roleLabel={t('donorDashboardTitle')} />

      <div className="flex-1 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <HeartHandshake className="h-6 w-6 text-red-600" aria-hidden="true" />
              Welcome, {profile?.full_name || 'Donor'}
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Track donation milestones, connect with verified blood banks, and confirm QR-verified slots.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {profile && (
              <>
                <BloodGroupBadge bloodGroup={profile.blood_group} />
                <StatusBadge status={profile.verification_status} />
              </>
            )}
            <button
              type="button"
              onClick={() => navigate('/messages')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              Messages ({unreadMessagesCount})
            </button>
          </div>
        </div>

        {profile && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
                <input type="checkbox" checked={profile.is_available} onChange={(e) => handleToggleAvailability('is_available', e.target.checked)} className="h-4 w-4 accent-red-600" />
                <span>Voluntarily Available to Donate</span>
              </label>

              <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
                <input type="checkbox" checked={profile.notifications_enabled} onChange={(e) => handleToggleAvailability('notifications_enabled', e.target.checked)} className="h-4 w-4 accent-red-600" />
                <span>Matching Alerts Enabled</span>
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={shareContactOnAccept} onChange={(e) => setShareContactOnAccept(e.target.checked)} className="h-4 w-4 accent-red-600" />
              <span>Share preferred contact when accepting a request</span>
            </label>
          </div>
        )}

        <ErrorMessage message={error} onRetry={loadAll} />

        {loading ? (
          <LoadingSpinner skeleton label="Loading donor workspace..." />
        ) : (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    { label: 'Profile Completion', value: `${completionPct}%` },
                    { label: 'Matching Requests', value: matchingRequests.length },
                    { label: 'Bank Invitations', value: pendingInvitations.length },
                    { label: 'Upcoming Appointments', value: upcomingAppointments.length },
                    { label: 'Unread Messages', value: unreadMessagesCount },
                    { label: 'Donations Logged', value: milestones?.total_donations ?? donations.length },
                  ].map((c) => (
                    <div key={c.label} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                      <p className="text-xs font-semibold text-slate-500">{c.label}</p>
                      <p className="mt-1 text-2xl font-extrabold text-slate-900">{c.value}</p>
                    </div>
                  ))}
                </div>

                {/* Milestones & Reminders */}
                {milestones && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Award className="h-5 w-5 text-red-600" aria-hidden="true" />
                        Voluntary Donor Milestones
                      </h2>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(milestones.badges || []).map((b, idx) => (
                          <div
                            key={b.code || idx}
                            className={`rounded-xl border p-3 text-xs ${
                              b.earned ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-slate-50 text-slate-400'
                            }`}
                          >
                            <p className="font-bold">{b.title}</p>
                            <p className="mt-0.5">{b.earned ? 'Earned' : `Target: ${b.target} donation(s)`}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Clock className="h-5 w-5 text-red-600" aria-hidden="true" />
                        Donation &amp; Appointment Reminders
                      </h2>
                      {(milestones.reminders || []).length === 0 ? (
                        <p className="text-sm text-slate-500">No active reminders right now.</p>
                      ) : (
                        <ul className="space-y-2.5">
                          {(milestones.reminders || []).map((rem) => (
                            <li key={rem.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                              <p className="font-bold text-slate-900">{rem.title}</p>
                              <p className="text-slate-600 mt-0.5 leading-relaxed">{rem.detail}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}

                {pendingInvitations.length > 0 && (
                  <div className="bg-white border border-red-200 rounded-2xl p-5 shadow-xs space-y-3">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Mail className="h-4 w-4 text-red-600" aria-hidden="true" />
                      Pending Blood Bank Invitations
                    </h2>
                    {pendingInvitations.map((inv) => (
                      <div key={inv.id} className="rounded-xl bg-red-50/60 border border-red-100 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{inv.blood_bank_name} ({inv.blood_bank_city})</p>
                          <p className="text-xs text-slate-600 mt-0.5">{inv.message}</p>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => handleInvitationRespond(inv, 'ACCEPT')} className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">
                            Accept Invitation
                          </button>
                          <button type="button" onClick={() => handleInvitationRespond(inv, 'DECLINE')} className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100">
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <NotificationPanel compact />
              </div>
            )}

            {activeTab === 'connections' && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <h2 className="text-lg font-bold text-slate-900">Donation Invitations</h2>
                  {invitations.length === 0 ? (
                    <EmptyState icon={Mail} title="No blood bank invitations yet" description="Verified blood banks can send invitations when you opt into notifications." />
                  ) : (
                    invitations.map((inv) => (
                      <div key={inv.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-wrap justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900">{inv.blood_bank_name}</h3>
                            <StatusBadge status={inv.status} label={inv.status_label} />
                          </div>
                          <p className="text-xs text-slate-500">{inv.blood_bank_city}</p>
                          <p className="text-sm text-slate-700">{inv.message}</p>
                        </div>
                        {inv.status === 'INVITATION_SENT' && (
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={() => handleInvitationRespond(inv, 'ACCEPT')} className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">Accept Invitation</button>
                            <button type="button" onClick={() => handleInvitationRespond(inv, 'DECLINE')} className="min-h-[38px] px-4 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100">Decline Invitation</button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {apptBank && (
                  <form onSubmit={handleRequestAppointment} className="bg-white border border-red-200 rounded-2xl p-5 space-y-3">
                    <h2 className="text-base font-bold text-slate-900">Request Appointment at {apptBank.name}</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input type="datetime-local" required value={apptDatetime} onChange={(e) => setApptDatetime(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                      <input placeholder="Preferred slot / notes" value={apptNotes} onChange={(e) => setApptNotes(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div className="flex gap-2">
                      <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold">Request Appointment</button>
                      <button type="button" onClick={() => setApptBank(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                    </div>
                  </form>
                )}

                <div className="space-y-3">
                  <h2 className="text-lg font-bold text-slate-900">Verified Blood Banks</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {bloodBanks.map((bank) => (
                      <BloodBankCard
                        key={bank.id}
                        bank={bank}
                        onViewDetails={() => navigate('/blood-banks')}
                        onContact={handleContactBloodBank}
                        onRequestAppointment={(b) => setApptBank(b)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'appointments' && (
              <div className="space-y-6">
                <h2 className="text-lg font-bold text-slate-900">Appointments &amp; QR Check-In Passes</h2>
                <AppointmentCalendar appointments={appointments} />

                {rescheduleTarget && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAppointmentAction(rescheduleTarget, 'RESCHEDULE', {
                        proposed_datetime: new Date(rescheduleDatetime).toISOString(),
                      });
                    }}
                    className="bg-white border border-amber-300 rounded-2xl p-5 space-y-3"
                  >
                    <h3 className="text-sm font-bold text-slate-900">Request Another Slot at {rescheduleTarget.blood_bank_name}</h3>
                    <input type="datetime-local" required value={rescheduleDatetime} onChange={(e) => setRescheduleDatetime(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <div className="flex gap-2">
                      <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">Propose New Time</button>
                      <button type="button" onClick={() => setRescheduleTarget(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                    </div>
                  </form>
                )}

                {appointments.length === 0 ? (
                  <EmptyState icon={Calendar} title="No appointments scheduled" description="Request an appointment from Blood Bank Connections." />
                ) : (
                  appointments.map((appt) => (
                    <AppointmentCard
                      key={appt.id}
                      appointment={appt}
                      role="DONOR"
                      onConfirm={(a) => handleAppointmentAction(a, 'CONFIRM')}
                      onDecline={(a) => handleAppointmentAction(a, 'DECLINE')}
                      onReschedule={(a) => setRescheduleTarget(a)}
                      onCancel={(a) => handleAppointmentAction(a, 'CANCEL')}
                    />
                  ))
                )}
              </div>
            )}

            {activeTab === 'camps' && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Blood Donation Camps</h2>
                {camps.length === 0 ? (
                  <EmptyState icon={Tent} title="No upcoming camps" description="Upcoming community drives from verified blood banks will appear here." />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {camps.map((c) => (
                      <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold text-slate-900">{c.title}</h3>
                            <p className="text-xs text-slate-500">{c.blood_bank_name} • {c.city}, {c.state}</p>
                          </div>
                          <span className="rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-xs font-bold text-red-700">{c.camp_date}</span>
                        </div>
                        <p className="text-xs text-slate-600">{c.venue} ({c.start_time.slice(0, 5)}–{c.end_time.slice(0, 5)})</p>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <span className="text-xs text-slate-500">Registered: {c.registered_count}/{c.capacity}</span>
                          {c.my_registration && c.my_registration.status !== 'CANCELLED' ? (
                            <div className="flex gap-2">
                              <button type="button" onClick={() => setCampQrModal({ camp: c, reg: c.my_registration })} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                                QR Pass
                              </button>
                              <button type="button" onClick={() => handleCampCancel(c)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700">
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button type="button" onClick={() => handleCampRegister(c)} className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700">
                              Register
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'matching' && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Matching Requests in Your Area</h2>
                {matchingRequests.length === 0 ? (
                  <EmptyState icon={ClipboardList} title="No matching requests right now" />
                ) : (
                  matchingRequests.map((req) => (
                    <RequestCard key={req.id} request={req} role="DONOR" onAccept={(r) => handleRespond(r, 'ACCEPT')} onDecline={(r) => handleRespond(r, 'DECLINE')} onReport={handleReportRequest} />
                  ))
                )}
              </div>
            )}

            {activeTab === 'search' && (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap gap-3 items-end">
                  <div>
                    <label htmlFor={`${formId}-sbg`} className="block text-xs font-bold text-slate-700 mb-1">Blood Group</label>
                    <select id={`${formId}-sbg`} value={searchBg} onChange={(e) => setSearchBg(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                      <option value="">All</option>
                      {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                    </select>
                  </div>
                  <div className="flex-1 min-w-[200px]">
                    <label htmlFor={`${formId}-scity`} className="block text-xs font-bold text-slate-700 mb-1">City</label>
                    <input id={`${formId}-scity`} type="search" placeholder="Filter by city" value={searchCity} onChange={(e) => setSearchCity(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                </div>
                {filteredOpenRequests.length === 0 ? (
                  <EmptyState icon={Search} title="No open blood requests match those filters" />
                ) : (
                  filteredOpenRequests.map((req) => (
                    <RequestCard key={req.id} request={req} role="DONOR" onAccept={(r) => handleRespond(r, 'ACCEPT')} onDecline={(r) => handleRespond(r, 'DECLINE')} onReport={handleReportRequest} />
                  ))
                )}
              </div>
            )}

            {activeTab === 'responses' && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Your Response History</h2>
                {responses.length === 0 ? (
                  <EmptyState icon={CheckSquare} title="No responses yet" />
                ) : (
                  responses.map((resp) => (
                    <div key={resp.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-wrap justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <BloodGroupBadge bloodGroup={resp.blood_request.blood_group} size="sm" />
                          <span className="font-bold text-slate-900">{resp.blood_request.hospital_name}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{resp.blood_request.city}, {resp.blood_request.state} • Required: {resp.blood_request.required_date}</p>
                      </div>
                      <StatusBadge status={resp.status} />
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'donations' && (
              <div className="space-y-6">
                {profile && (
                  <div className="bg-white border border-red-200 rounded-2xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-red-700">Voluntary Donor Passport</span>
                      <h2 className="text-lg font-extrabold text-slate-900">{profile.full_name}</h2>
                      <p className="text-xs text-slate-600">
                        {profile.locality ? `${profile.locality}, ` : ''}{profile.city}, {profile.district} (Karnataka) • Verification: {profile.verification_status}
                      </p>
                      <p className="text-[11px] text-slate-500">Informational record only — medical eligibility is always assessed on site by licensed blood banks.</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <BloodGroupBadge bloodGroup={profile.blood_group} />
                      <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-center">
                        <p className="text-[11px] text-slate-500 font-semibold">Donations</p>
                        <p className="text-lg font-extrabold text-slate-900">{milestones?.total_donations ?? donations.length}</p>
                      </div>
                    </div>
                  </div>
                )}

                {milestones && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                    <h2 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
                      <Award className="h-5 w-5 text-red-600" aria-hidden="true" />
                      Earned Milestones ({milestones.total_donations} donations, {milestones.total_units_donated} units)
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {milestones.badges?.map((b) => (
                        <div key={b.code} className={`rounded-xl border p-3 text-xs ${b.earned ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-slate-50 text-slate-400'}`}>
                          <p className="font-bold">{b.title}</p>
                          <p className="mt-1">{b.earned ? 'Unlocked' : `Need ${b.target}`}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleAddDonation} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                  <h2 className="text-base font-bold text-slate-900">Log a Completed Voluntary Donation</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <input required placeholder="Blood Bank / Hospital *" value={donationForm.blood_bank_name} onChange={(e) => setDonationForm((f) => ({ ...f, blood_bank_name: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input required placeholder="City *" value={donationForm.city} onChange={(e) => setDonationForm((f) => ({ ...f, city: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input type="date" required value={donationForm.donation_date} onChange={(e) => setDonationForm((f) => ({ ...f, donation_date: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input type="number" min={1} max={5} value={donationForm.units_donated} onChange={(e) => setDonationForm((f) => ({ ...f, units_donated: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <button type="submit" className="min-h-[42px] px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">Save Donation Record</button>
                </form>

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                    <h2 className="text-sm font-bold text-slate-900">Your Donation History</h2>
                  </div>
                  {donations.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500">No donations logged yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                          <tr>
                            <th scope="col" className="px-4 py-3">Date</th>
                            <th scope="col" className="px-4 py-3">Blood Bank</th>
                            <th scope="col" className="px-4 py-3">City</th>
                            <th scope="col" className="px-4 py-3">Units</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {donations.map((d) => (
                            <tr key={d.id}>
                              <td className="px-4 py-3 font-medium text-slate-900">{d.donation_date}</td>
                              <td className="px-4 py-3 text-slate-700">{d.blood_bank_name}</td>
                              <td className="px-4 py-3 text-slate-600">{d.city}</td>
                              <td className="px-4 py-3 text-slate-700">{d.units_donated}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'profile' && profile && (
              <form onSubmit={handleProfileSave} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Update Karnataka Donor Profile &amp; Privacy Consent</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input value={profile.full_name || ''} onChange={(e) => setProfile((p) => ({ ...p, full_name: e.target.value }))} placeholder="Full Name" className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <input value={profile.phone || ''} onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))} placeholder="Phone (Private)" className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <select aria-label="Karnataka District" value={profile.district || ''} onChange={(e) => { const d = e.target.value; const c = getCities(d)[0] || ''; setProfile((p) => ({ ...p, district: d, city: c })); }} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                    {districts.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <input list={`${formId}-pcities`} value={profile.city || ''} onChange={(e) => setProfile((p) => ({ ...p, city: e.target.value }))} placeholder="City / Town" className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white" />
                  <datalist id={`${formId}-pcities`}>
                    {cities.map((c) => <option key={c} value={c} />)}
                  </datalist>
                  <input value={profile.locality || ''} onChange={(e) => setProfile((p) => ({ ...p, locality: e.target.value }))} placeholder="Locality / Area (e.g. Indiranagar)" className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <select value={profile.preferred_contact_method} onChange={(e) => setProfile((p) => ({ ...p, preferred_contact_method: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                    <option value="IN_APP">In-App Notification</option>
                    <option value="EMAIL">Email (Consent-based)</option>
                    <option value="PHONE">Phone (Consent-based)</option>
                  </select>
                </div>
                <label className="flex items-center gap-2.5 text-sm text-slate-700">
                  <input type="checkbox" checked={Boolean(profile.location_discovery_enabled)} onChange={(e) => setProfile((p) => ({ ...p, location_discovery_enabled: e.target.checked }))} className="h-4 w-4 accent-red-600" />
                  Allow distance-based discovery near my approximate Karnataka city/locality.
                </label>
                <label className="flex items-center gap-2.5 text-sm text-slate-700">
                  <input type="checkbox" checked={Boolean(profile.consent_to_requests)} onChange={(e) => setProfile((p) => ({ ...p, consent_to_requests: e.target.checked }))} className="h-4 w-4 accent-red-600" />
                  I consent to receive voluntary blood request alerts and blood bank invitations.
                </label>
                <button type="submit" className="min-h-[44px] px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">Save Profile</button>
              </form>
            )}

            {activeTab === 'notifications' && <NotificationPanel />}
          </>
        )}
      </div>

      <AppointmentQRModal
        isOpen={Boolean(campQrModal)}
        title={`Camp QR Pass — ${campQrModal?.camp?.title || ''}`}
        subtitle={`${campQrModal?.camp?.camp_date || ''} • ${campQrModal?.camp?.venue || ''}`}
        checkinToken={campQrModal?.reg?.checkin_token}
        checkedInAt={campQrModal?.reg?.checked_in_at}
        onClose={() => setCampQrModal(null)}
      />
    </div>
  );
}
