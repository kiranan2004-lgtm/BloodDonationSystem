import { useCallback, useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  ClipboardList,
  Droplets,
  FileCheck2,
  LayoutDashboard,
  Mail,
  MessageSquare,
  QrCode,
  Send,
  Tent,
  Users,
} from 'lucide-react';
import api, { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useLocations } from '../hooks/useLocations';
import { BLOOD_GROUPS, RADIUS_OPTIONS, formatDistanceKm } from '../utils/locations';
import Sidebar from '../components/Sidebar';
import StatusBadge from '../components/StatusBadge';
import BloodGroupBadge from '../components/BloodGroupBadge';
import AppointmentCard from '../components/AppointmentCard';
import AppointmentCalendar from '../components/AppointmentCalendar';
import NotificationPanel from '../components/NotificationPanel';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';

export default function BloodBankDashboard() {
  const { unreadCount, unreadMessagesCount, showToast } = useAuth();
  const { t } = useLanguage();
  const { districts, getCities } = useLocations();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('overview');
  const [dashboard, setDashboard] = useState(null);
  const [profile, setProfile] = useState(null);
  const [donors, setDonors] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [inventoryAudit, setInventoryAudit] = useState([]);
  const [camps, setCamps] = useState([]);
  const [requests, setRequests] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Donor search filters
  const [donorBg, setDonorBg] = useState('');
  const [donorCity, setDonorCity] = useState('');
  const [donorRadius, setDonorRadius] = useState('all');
  const [donorAvailOnly, setDonorAvailOnly] = useState(false);

  // Actions
  const [inviteTarget, setInviteTarget] = useState(null);
  const [inviteMessage, setInviteMessage] = useState('');
  const [apptTarget, setApptTarget] = useState(null);
  const [apptDatetime, setApptDatetime] = useState('');
  const [apptNotes, setApptNotes] = useState('');
  const [completeTarget, setCompleteTarget] = useState(null);
  const [completeNotes, setCompleteNotes] = useState('');
  const [recordDonation, setRecordDonation] = useState(true);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDatetime, setRescheduleDatetime] = useState('');

  // QR Check-In
  const [qrTokenInput, setQrTokenInput] = useState('');
  const [campQrTokenInput, setCampQrTokenInput] = useState('');

  // Inventory Form
  const todayStr = new Date().toISOString().split('T')[0];
  const [invForm, setInvForm] = useState({
    blood_group: 'O+',
    component_type: 'PRBC',
    units_available: 1,
    bag_batch_code: '',
    collected_date: todayStr,
    expiry_date: todayStr,
    notes: '',
  });

  // Camp Form
  const [campForm, setCampForm] = useState({
    title: '',
    description: '',
    district: 'Bengaluru Urban',
    city: 'Bengaluru',
    locality: '',
    venue: '',
    camp_date: todayStr,
    start_time: '09:30',
    end_time: '16:30',
    capacity: 60,
  });

  // Request response inline
  const [respondReqTarget, setRespondReqTarget] = useState(null);
  const [respondReqMsg, setRespondReqMsg] = useState('');

  // Verification upload
  const [docType, setDocType] = useState('SBTC / NBTC License Certificate');
  const [regRef, setRegRef] = useState('');
  const [docFile, setDocFile] = useState(null);
  const [docNotes, setDocNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  const formId = useId();

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, donorRes, invRes, apptRes, stockRes, campRes, reqRes, verRes] = await Promise.all([
        api.get('/blood-banks/me/dashboard/'),
        api.get('/blood-banks/me/donors/'),
        api.get('/communications/invitations/'),
        api.get('/communications/appointments/'),
        api.get('/blood-banks/me/inventory/'),
        api.get('/blood-banks/me/camps/'),
        api.get('/blood-banks/me/requests/'),
        api.get('/blood-banks/me/verification/'),
      ]);
      setDashboard(dashRes.data);
      setProfile(dashRes.data.blood_bank);
      setRegRef(dashRes.data.blood_bank?.registration_number || '');
      setDonors(donorRes.data.results || donorRes.data || []);
      setInvitations(invRes.data.results || []);
      setAppointments(apptRes.data.results || []);
      setInventory(stockRes.data.results || []);
      setInventoryAudit(stockRes.data.audit_history || []);
      setCamps(campRes.data.results || []);
      setRequests(reqRes.data.results || reqRes.data || []);
      setVerifications(verRes.data.results || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load Blood Bank dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSendInvitation = async (e) => {
    e.preventDefault();
    if (!inviteTarget) return;
    try {
      await api.post('/communications/invitations/', { donor: inviteTarget.id, message: inviteMessage });
      showToast(`Invitation sent to ${inviteTarget.display_name}.`, 'success');
      setInviteTarget(null);
      setInviteMessage('');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not send invitation.'));
    }
  };

  const handleScheduleAppointment = async (e) => {
    e.preventDefault();
    if (!apptTarget) return;
    try {
      await api.post('/communications/appointments/', {
        donor: apptTarget.id,
        proposed_datetime: new Date(apptDatetime).toISOString(),
        slot_notes: apptNotes,
      });
      showToast(`Appointment proposed for ${apptTarget.display_name}.`, 'success');
      setApptTarget(null);
      setApptDatetime('');
      setApptNotes('');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not schedule appointment.'));
    }
  };

  const handleQRCheckIn = async (e) => {
    e.preventDefault();
    if (!qrTokenInput.trim()) return;
    try {
      const res = await api.post('/communications/appointments/qr-checkin/', { checkin_token: qrTokenInput.trim() });
      showToast(`Checked in ${res.data.donor_name} (${res.data.donor_blood_group})!`, 'success');
      setQrTokenInput('');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Invalid or unauthorized appointment QR token.'));
    }
  };

  const handleCampQRCheckIn = async (e) => {
    e.preventDefault();
    if (!campQrTokenInput.trim()) return;
    try {
      const res = await api.post('/blood-banks/me/camps/qr-checkin/', { checkin_token: campQrTokenInput.trim() });
      showToast(`Camp attendee ${res.data.donor_name} marked Attended!`, 'success');
      setCampQrTokenInput('');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Invalid camp QR token.'));
    }
  };

  const handleAddInventory = async (e) => {
    e.preventDefault();
    try {
      await api.post('/blood-banks/me/inventory/', {
        ...invForm,
        units_available: Number(invForm.units_available),
      });
      showToast('Blood component batch added.', 'success');
      setInvForm((f) => ({ ...f, bag_batch_code: '', notes: '' }));
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not add inventory batch.'));
    }
  };

  const handleInventoryStatus = async (itemId, status) => {
    try {
      await api.patch(`/blood-banks/me/inventory/${itemId}/`, { status });
      showToast(`Batch status updated to ${status}.`, 'info');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not update batch status.'));
    }
  };

  const handleCreateCamp = async (e) => {
    e.preventDefault();
    try {
      await api.post('/blood-banks/me/camps/', {
        ...campForm,
        capacity: Number(campForm.capacity),
      });
      showToast('Donation camp published.', 'success');
      setCampForm((f) => ({ ...f, title: '', description: '', venue: '' }));
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not create donation camp.'));
    }
  };

  const handleMessageDonor = async (donor) => {
    try {
      const res = await api.post('/communications/conversations/', {
        donor: donor.id,
        subject: `Voluntary Donation Coordination (${donor.blood_group})`,
      });
      navigate(`/messages/${res.data.id}`);
    } catch (err) {
      setError(extractApiError(err, 'Unable to start conversation with donor.'));
    }
  };

  const handleAppointmentAction = async (appt, action, extra = {}) => {
    try {
      await api.patch(`/communications/appointments/${appt.id}/`, { action, ...extra });
      showToast(`Appointment updated (${action.toLowerCase()}).`, 'success');
      setCompleteTarget(null);
      setRescheduleTarget(null);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Could not update appointment.'));
    }
  };

  const handleRespondToRequest = async (e) => {
    e.preventDefault();
    if (!respondReqTarget) return;
    try {
      const res = await api.post(`/blood-banks/me/requests/${respondReqTarget.id}/respond/`, { message: respondReqMsg });
      showToast('Response sent and conversation opened with requester.', 'success');
      setRespondReqTarget(null);
      setRespondReqMsg('');
      navigate(`/messages/${res.data.conversation_id}`);
    } catch (err) {
      setError(extractApiError(err, 'Unable to respond to request.'));
    }
  };

  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.patch('/blood-banks/me/', {
        name: profile.name,
        working_hours: profile.working_hours,
        contact_phone: profile.contact_phone,
        address: profile.address,
        authorized_availability_summary: profile.authorized_availability_summary,
      });
      setProfile(res.data);
      showToast('Blood bank profile saved.', 'success');
    } catch (err) {
      setError(extractApiError(err, 'Failed to save blood bank profile.'));
    }
  };

  const handleVerificationUpload = async (e) => {
    e.preventDefault();
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('document_type', docType);
      fd.append('registration_reference', regRef);
      fd.append('notes', docNotes);
      if (docFile) fd.append('document_file', docFile);

      await api.post('/blood-banks/me/verification/', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      showToast('Verification document submitted for administrator review.', 'success');
      setDocFile(null);
      setDocNotes('');
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, 'Failed to upload verification document.'));
    } finally {
      setUploading(false);
    }
  };

  const filteredDonors = donors.filter((d) => {
    if (donorBg && d.blood_group !== donorBg) return false;
    if (donorCity.trim() && !d.city.toLowerCase().includes(donorCity.trim().toLowerCase())) return false;
    if (donorAvailOnly && !d.is_available) return false;
    if (donorRadius !== 'all' && d.distance_km != null && Number(d.distance_km) > Number(donorRadius)) return false;
    return true;
  });

  const expiryAlerts = inventory.filter((i) => ['NEAR_EXPIRY', 'EXPIRED'].includes(i.status));
  const metrics = dashboard?.metrics || {};
  const sidebarItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'donors', label: 'Donor Management', icon: Users },
    { id: 'inventory', label: 'Inventory & Expiry', icon: Droplets, badge: metrics.inventory_alerts || 0 },
    { id: 'camps', label: 'Donation Camps', icon: Tent, badge: metrics.upcoming_camps || 0 },
    { id: 'invitations', label: 'Donation Invitations', icon: Mail, badge: metrics.pending_invitations || 0 },
    { id: 'appointments', label: 'Appointments & QR', icon: Calendar, badge: metrics.confirmed_appointments || 0 },
    { id: 'requests', label: 'Blood Requests', icon: ClipboardList, badge: metrics.open_requests || 0 },
    { id: 'verification', label: 'Verification & Profile', icon: FileCheck2 },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
  ];

  const campCities = getCities(campForm.district);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col lg:flex-row gap-6">
      <Sidebar items={sidebarItems} activeTab={activeTab} onSelectTab={setActiveTab} roleLabel={t('bloodBankDashboardTitle')} />

      <div className="flex-1 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <Building2 className="h-6 w-6 text-red-600" aria-hidden="true" />
              {profile?.name || t('bloodBankDashboardTitle')}
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Manage opted-in donors, component inventory &amp; expiry alerts, camps, and QR appointment check-ins.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {profile && <StatusBadge status={profile.verification_status} label={profile.verification_label} />}
            <button type="button" onClick={() => navigate('/messages')} className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              Messages ({unreadMessagesCount})
            </button>
          </div>
        </div>

        {profile && profile.verification_status !== 'VERIFIED' && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <strong>Verification Pending:</strong> Submit your license document under &ldquo;Verification &amp; Profile&rdquo; to enable donor invitations, camps, and messaging.
          </div>
        )}

        <ErrorMessage message={error} onRetry={loadAll} />

        {loading ? (
          <LoadingSpinner skeleton label="Loading Blood Bank workspace..." />
        ) : (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    { label: 'Opted-In Donors', value: metrics.opted_in_donors },
                    { label: 'Inventory Units', value: metrics.total_inventory_units },
                    { label: 'Expiry Alerts', value: metrics.inventory_alerts },
                    { label: 'Confirmed Slots', value: metrics.confirmed_appointments },
                    { label: 'Upcoming Camps', value: metrics.upcoming_camps },
                    { label: 'Completed Donations', value: metrics.completed_donations },
                  ].map((c) => (
                    <div key={c.label} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                      <p className="text-xs font-semibold text-slate-500">{c.label}</p>
                      <p className="mt-1 text-2xl font-extrabold text-slate-900">{c.value ?? 0}</p>
                    </div>
                  ))}
                </div>

                {expiryAlerts.length > 0 && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="text-xs text-amber-950">
                      <p className="font-bold">{expiryAlerts.length} Blood Component Batch(es) Near Expiry or Expired</p>
                      <p className="mt-0.5">Review the Inventory &amp; Expiry tab. All clinical component release or quarantine decisions must be executed by qualified blood bank staff.</p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                    <h2 className="text-base font-bold text-slate-900">Quick Coordination Actions</h2>
                    <div className="flex flex-wrap gap-2.5">
                      <button type="button" onClick={() => setActiveTab('donors')} className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700">Donor Management</button>
                      <button type="button" onClick={() => setActiveTab('inventory')} className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100">Manage Inventory</button>
                      <button type="button" onClick={() => setActiveTab('appointments')} className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100">QR Check-In</button>
                      <button type="button" onClick={() => setActiveTab('camps')} className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100">Donation Camps</button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2">
                    <h2 className="text-base font-bold text-slate-900">Recent Appointments</h2>
                    {appointments.length === 0 ? (
                      <p className="text-sm text-slate-500">No appointments scheduled yet.</p>
                    ) : (
                      appointments.slice(0, 3).map((a) => (
                        <div key={a.id} className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
                          <span><strong>{a.donor_name}</strong> ({a.donor_blood_group}) • {new Date(a.proposed_datetime).toLocaleDateString('en-IN')}</span>
                          <StatusBadge status={a.status} label={a.status_label} />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'inventory' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
                  <strong>Clinical Inventory Notice:</strong> Component tracking reflects staff-logged blood centre batches only. Screening, cross-matching, and blood release must always be authorized by qualified clinical professionals.
                </div>

                <form onSubmit={handleAddInventory} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                  <h2 className="text-base font-bold text-slate-900">Log Blood Component Batch</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor={`${formId}-ibg`} className="block text-xs font-bold text-slate-700 mb-1">Blood Group *</label>
                      <select id={`${formId}-ibg`} value={invForm.blood_group} onChange={(e) => setInvForm((f) => ({ ...f, blood_group: e.target.value }))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                        {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`${formId}-icomp`} className="block text-xs font-bold text-slate-700 mb-1">Component Type *</label>
                      <select id={`${formId}-icomp`} value={invForm.component_type} onChange={(e) => setInvForm((f) => ({ ...f, component_type: e.target.value }))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                        <option value="WHOLE_BLOOD">Whole Blood</option>
                        <option value="PRBC">Packed Red Blood Cells (PRBC)</option>
                        <option value="PLATELETS">Platelet Concentrate</option>
                        <option value="FFP">Fresh Frozen Plasma (FFP)</option>
                        <option value="CRYOPRECIPITATE">Cryoprecipitate</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`${formId}-iunits`} className="block text-xs font-bold text-slate-700 mb-1">Units *</label>
                      <input id={`${formId}-iunits`} type="number" min={1} max={500} required value={invForm.units_available} onChange={(e) => setInvForm((f) => ({ ...f, units_available: e.target.value }))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label htmlFor={`${formId}-ibatch`} className="block text-xs font-bold text-slate-700 mb-1">Batch Code *</label>
                      <input id={`${formId}-ibatch`} required placeholder="e.g. KEM-PRBC-105" value={invForm.bag_batch_code} onChange={(e) => setInvForm((f) => ({ ...f, bag_batch_code: e.target.value }))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label htmlFor={`${formId}-icol`} className="block text-xs font-bold text-slate-700 mb-1">Collected Date *</label>
                      <input id={`${formId}-icol`} type="date" required value={invForm.collected_date} onChange={(e) => setInvForm((f) => ({ ...f, collected_date: e.target.value }))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label htmlFor={`${formId}-iexp`} className="block text-xs font-bold text-slate-700 mb-1">Expiry Date *</label>
                      <input id={`${formId}-iexp`} type="date" required value={invForm.expiry_date} onChange={(e) => setInvForm((f) => ({ ...f, expiry_date: e.target.value }))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                  </div>
                  <button type="submit" className="min-h-[42px] px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">Add Component Batch</button>
                </form>

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                    <h2 className="text-sm font-bold text-slate-900">Component Inventory &amp; Expiry Status ({inventory.length})</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                        <tr>
                          <th scope="col" className="px-4 py-3">Batch</th>
                          <th scope="col" className="px-4 py-3">Group</th>
                          <th scope="col" className="px-4 py-3">Component</th>
                          <th scope="col" className="px-4 py-3">Units</th>
                          <th scope="col" className="px-4 py-3">Expiry</th>
                          <th scope="col" className="px-4 py-3">Status</th>
                          <th scope="col" className="px-4 py-3">Clinician Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {inventory.map((item) => (
                          <tr key={item.id}>
                            <td className="px-4 py-3 font-mono text-xs font-bold text-slate-800">{item.bag_batch_code}</td>
                            <td className="px-4 py-3"><BloodGroupBadge bloodGroup={item.blood_group} size="sm" /></td>
                            <td className="px-4 py-3 text-slate-700">{item.component_label}</td>
                            <td className="px-4 py-3 font-semibold text-slate-900">{item.units_available}</td>
                            <td className="px-4 py-3 text-xs text-slate-600">{item.expiry_date}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                                  item.status === 'EXPIRED'
                                    ? 'bg-rose-100 text-rose-800'
                                    : item.status === 'NEAR_EXPIRY'
                                    ? 'bg-amber-100 text-amber-900'
                                    : item.status === 'AVAILABLE'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {item.status_label}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex gap-1.5">
                                <button type="button" onClick={() => handleInventoryStatus(item.id, 'RESERVED')} className="px-2 py-1 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100">Reserve</button>
                                <button type="button" onClick={() => handleInventoryStatus(item.id, 'RELEASED_BY_CLINICIAN')} className="px-2 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800">Release</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {inventoryAudit.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2.5">
                    <h3 className="text-sm font-bold text-slate-900">Recent Inventory Audit History</h3>
                    <div className="space-y-2 text-xs">
                      {inventoryAudit.slice(0, 6).map((log) => (
                        <div key={log.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-2 text-slate-600">
                          <span>
                            <strong className="text-slate-800">{log.action}</strong> — Batch {log.details?.bag_batch_code || log.target_id} ({log.details?.units_available ?? '-'} units)
                          </span>
                          <span className="text-slate-400">{new Date(log.created_at).toLocaleString('en-IN')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'camps' && (
              <div className="space-y-6">
                <form onSubmit={handleCreateCamp} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                  <h2 className="text-base font-bold text-slate-900">Create Blood Donation Camp</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <input required placeholder="Camp Title *" value={campForm.title} onChange={(e) => setCampForm((f) => ({ ...f, title: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input required placeholder="Venue Address *" value={campForm.venue} onChange={(e) => setCampForm((f) => ({ ...f, venue: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input type="number" min={10} max={2000} required placeholder="Capacity" value={campForm.capacity} onChange={(e) => setCampForm((f) => ({ ...f, capacity: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <select aria-label="Camp District" value={campForm.district} onChange={(e) => { const d = e.target.value; const c = getCities(d)[0] || ''; setCampForm((f) => ({ ...f, district: d, city: c })); }} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                      {districts.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                    <input list={`${formId}-ccities`} placeholder="City / Town *" value={campForm.city} onChange={(e) => setCampForm((f) => ({ ...f, city: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white" />
                    <datalist id={`${formId}-ccities`}>
                      {campCities.map((c) => <option key={c} value={c} />)}
                    </datalist>
                    <input placeholder="Locality / Area" value={campForm.locality} onChange={(e) => setCampForm((f) => ({ ...f, locality: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input type="date" required value={campForm.camp_date} onChange={(e) => setCampForm((f) => ({ ...f, camp_date: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input type="time" required value={campForm.start_time} onChange={(e) => setCampForm((f) => ({ ...f, start_time: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input type="time" required value={campForm.end_time} onChange={(e) => setCampForm((f) => ({ ...f, end_time: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <textarea rows={2} placeholder="Camp description & screening notes" value={campForm.description} onChange={(e) => setCampForm((f) => ({ ...f, description: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <button type="submit" className="min-h-[42px] px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">Publish Camp</button>
                </form>

                <form onSubmit={handleCampQRCheckIn} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[240px]">
                    <label htmlFor={`${formId}-cqr`} className="block text-xs font-bold text-slate-700 mb-1">Camp QR Attendee Check-In Token</label>
                    <input id={`${formId}-cqr`} placeholder="Paste scanned camp QR token (UUID)" value={campQrTokenInput} onChange={(e) => setCampQrTokenInput(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono" />
                  </div>
                  <button type="submit" className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    Verify Camp Check-In
                  </button>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {camps.map((c) => (
                    <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2">
                      <div className="flex justify-between gap-2">
                        <h3 className="text-base font-bold text-slate-900">{c.title}</h3>
                        <StatusBadge status={c.status} label={c.status_label} />
                      </div>
                      <p className="text-xs text-slate-500">{c.camp_date} • {c.venue} ({c.city})</p>
                      <p className="text-xs font-semibold text-slate-700">Registered Donors: {c.registered_count} / {c.capacity}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'donors' && (
              <div className="space-y-5">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap gap-3 items-end">
                  <div>
                    <label htmlFor={`${formId}-dbg`} className="block text-xs font-bold text-slate-700 mb-1">Blood Group</label>
                    <select id={`${formId}-dbg`} value={donorBg} onChange={(e) => setDonorBg(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                      <option value="">All</option>
                      {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                    </select>
                  </div>
                  <div className="flex-1 min-w-[160px]">
                    <label htmlFor={`${formId}-dcity`} className="block text-xs font-bold text-slate-700 mb-1">City / Town</label>
                    <input id={`${formId}-dcity`} type="search" placeholder="Filter by city" value={donorCity} onChange={(e) => setDonorCity(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label htmlFor={`${formId}-drad`} className="block text-xs font-bold text-slate-700 mb-1">Distance From Centre</label>
                    <select id={`${formId}-drad`} value={donorRadius} onChange={(e) => setDonorRadius(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                      {RADIUS_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-2 min-h-[42px] text-sm font-medium text-slate-700">
                    <input type="checkbox" checked={donorAvailOnly} onChange={(e) => setDonorAvailOnly(e.target.checked)} className="h-4 w-4 accent-red-600" />
                    Available only
                  </label>
                </div>

                {inviteTarget && (
                  <form onSubmit={handleSendInvitation} className="bg-white border border-red-200 rounded-2xl p-5 space-y-3">
                    <h2 className="text-base font-bold text-slate-900">Send Donation Invitation to {inviteTarget.display_name} ({inviteTarget.blood_group})</h2>
                    <textarea required rows={2} placeholder="Write a respectful voluntary donation invitation..." value={inviteMessage} onChange={(e) => setInviteMessage(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <div className="flex gap-2">
                      <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700">Send Invitation</button>
                      <button type="button" onClick={() => setInviteTarget(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                    </div>
                  </form>
                )}

                {apptTarget && (
                  <form onSubmit={handleScheduleAppointment} className="bg-white border border-red-200 rounded-2xl p-5 space-y-3">
                    <h2 className="text-base font-bold text-slate-900">Propose Appointment for {apptTarget.display_name}</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input type="datetime-local" required value={apptDatetime} onChange={(e) => setApptDatetime(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                      <input placeholder="Slot notes (e.g. Ground Floor Screening Desk)" value={apptNotes} onChange={(e) => setApptNotes(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div className="flex gap-2">
                      <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700">Propose Slot</button>
                      <button type="button" onClick={() => setApptTarget(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                    </div>
                  </form>
                )}

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                    <h2 className="text-sm font-bold text-slate-900">Opted-In Voluntary Donors ({filteredDonors.length})</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                        <tr>
                          <th scope="col" className="px-4 py-3">Donor</th>
                          <th scope="col" className="px-4 py-3">Blood Group</th>
                          <th scope="col" className="px-4 py-3">City &amp; District</th>
                          <th scope="col" className="px-4 py-3">Availability</th>
                          <th scope="col" className="px-4 py-3">Last Self-Reported</th>
                          <th scope="col" className="px-4 py-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredDonors.map((d) => (
                          <tr key={d.id}>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-slate-900">{d.display_name}</p>
                              <StatusBadge status={d.verification_status} label={d.verification_label} />
                            </td>
                            <td className="px-4 py-3"><BloodGroupBadge bloodGroup={d.blood_group} size="sm" /></td>
                            <td className="px-4 py-3 text-slate-600">
                              <p>{d.city}, {d.district}</p>
                              {d.distance_km != null && (
                                <span className="inline-block mt-0.5 rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-bold text-red-700">
                                  {formatDistanceKm(d.distance_km)}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${d.is_available ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                                {d.is_available ? 'Available' : 'Unavailable'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">{d.last_donation_date || 'Not provided'}</td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1.5">
                                <button type="button" onClick={() => { setInviteTarget(d); setInviteMessage(`Hello! ${profile?.name} invites you to coordinate a voluntary ${d.blood_group} donation slot.`); }} className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700">Invite</button>
                                <button type="button" onClick={() => setApptTarget(d)} className="px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100">Schedule</button>
                                <button type="button" onClick={() => handleMessageDonor(d)} className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50">Message</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'invitations' && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Sent Donation Invitations</h2>
                {invitations.length === 0 ? (
                  <EmptyState icon={Mail} title="No invitations sent" description="Use Donor Management to invite opted-in donors." />
                ) : (
                  invitations.map((inv) => (
                    <div key={inv.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-wrap justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{inv.donor_name}</span>
                          <BloodGroupBadge bloodGroup={inv.donor_blood_group} size="sm" />
                          <StatusBadge status={inv.status} label={inv.status_label} />
                        </div>
                        <p className="text-sm text-slate-600 mt-1">{inv.message}</p>
                      </div>
                      <span className="text-xs text-slate-400">{new Date(inv.created_at).toLocaleString('en-IN')}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'appointments' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-slate-900">Appointment Management &amp; QR Check-In</h2>
                </div>

                {/* QR Check-In Verifier */}
                <form onSubmit={handleQRCheckIn} className="bg-white border border-red-200 rounded-2xl p-5 shadow-xs flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[240px]">
                    <label htmlFor={`${formId}-qr`} className="block text-xs font-bold text-slate-800 mb-1">
                      Donor Appointment QR Check-In Token
                    </label>
                    <input
                      id={`${formId}-qr`}
                      placeholder="Scan or paste donor appointment QR token (UUID)"
                      value={qrTokenInput}
                      onChange={(e) => setQrTokenInput(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono"
                    />
                  </div>
                  <button type="submit" className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    Verify &amp; Check In Donor
                  </button>
                </form>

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
                    <h3 className="text-sm font-bold text-slate-900">Reschedule Appointment for {rescheduleTarget.donor_name}</h3>
                    <input type="datetime-local" required value={rescheduleDatetime} onChange={(e) => setRescheduleDatetime(e.target.value)} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <div className="flex gap-2">
                      <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">Save New Slot</button>
                      <button type="button" onClick={() => setRescheduleTarget(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                    </div>
                  </form>
                )}

                {completeTarget && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAppointmentAction(completeTarget, 'COMPLETE', {
                        screening_completed_by_staff: true,
                        record_donation: recordDonation,
                        units_donated: 1,
                        outcome_notes: completeNotes,
                      });
                    }}
                    className="bg-white border border-emerald-300 rounded-2xl p-5 space-y-3"
                  >
                    <h3 className="text-sm font-bold text-slate-900">Record Staff Screening Outcome — {completeTarget.donor_name}</h3>
                    <textarea required rows={2} placeholder="Clinical screening & outcome summary (conducted by qualified blood bank staff)" value={completeNotes} onChange={(e) => setCompleteNotes(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input type="checkbox" checked={recordDonation} onChange={(e) => setRecordDonation(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
                      Also add completed donation event to donor&apos;s history
                    </label>
                    <div className="flex gap-2">
                      <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Mark Completed</button>
                      <button type="button" onClick={() => setCompleteTarget(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                    </div>
                  </form>
                )}

                {appointments.length === 0 ? (
                  <EmptyState icon={Calendar} title="No appointments yet" description="Schedule an appointment from Donor Management." />
                ) : (
                  appointments.map((appt) => (
                    <AppointmentCard
                      key={appt.id}
                      appointment={appt}
                      role="BLOOD_BANK"
                      onConfirm={(a) => handleAppointmentAction(a, 'CONFIRM')}
                      onReschedule={(a) => setRescheduleTarget(a)}
                      onComplete={(a) => setCompleteTarget(a)}
                      onCancel={(a) => handleAppointmentAction(a, 'CANCEL')}
                    />
                  ))
                )}
              </div>
            )}

            {activeTab === 'requests' && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Active Blood Requests</h2>
                {respondReqTarget && (
                  <form onSubmit={handleRespondToRequest} className="bg-white border border-red-200 rounded-2xl p-5 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900">Respond to {respondReqTarget.blood_group} Request — {respondReqTarget.hospital_name}</h3>
                    <textarea required rows={2} placeholder="Provide hospital cross-matching desk guidance..." value={respondReqMsg} onChange={(e) => setRespondReqMsg(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <div className="flex gap-2">
                      <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1.5">
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        Send &amp; Open Chat
                      </button>
                      <button type="button" onClick={() => setRespondReqTarget(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                    </div>
                  </form>
                )}
                {requests.length === 0 ? (
                  <EmptyState icon={ClipboardList} title="No active blood requests" />
                ) : (
                  requests.map((r) => (
                    <div key={r.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-wrap justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <BloodGroupBadge bloodGroup={r.blood_group} size="sm" />
                          <StatusBadge status={r.status} label={r.status_label} />
                          <StatusBadge status={r.urgency} label={r.urgency_label} />
                        </div>
                        <p className="font-bold text-slate-900 mt-2">{r.hospital_name}</p>
                        <p className="text-xs text-slate-600">{r.city}, {r.district}, {r.state} • {r.units_required} unit(s) • Required: {r.required_date}</p>
                      </div>
                      <button type="button" onClick={() => setRespondReqTarget(r)} className="self-center min-h-[40px] px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700">
                        Respond to Requester
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'verification' && profile && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handleProfileUpdate} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                  <h2 className="text-base font-bold text-slate-900">Organization Profile</h2>
                  <input value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} placeholder="Blood Bank Name" className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <input value={profile.working_hours} onChange={(e) => setProfile((p) => ({ ...p, working_hours: e.target.value }))} placeholder="Working Hours" className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <input value={profile.contact_phone} onChange={(e) => setProfile((p) => ({ ...p, contact_phone: e.target.value }))} placeholder="Desk Phone" className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <textarea rows={2} placeholder="Authorized Availability Summary (Optional)" value={profile.authorized_availability_summary || ''} onChange={(e) => setProfile((p) => ({ ...p, authorized_availability_summary: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <button type="submit" className="min-h-[42px] px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">Save Profile</button>
                </form>

                <div className="space-y-4">
                  <form onSubmit={handleVerificationUpload} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                    <h2 className="text-base font-bold text-slate-900">Submit Verification Documents</h2>
                    <input required value={docType} onChange={(e) => setDocType(e.target.value)} placeholder="Document Type" className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input required value={regRef} onChange={(e) => setRegRef(e.target.value)} placeholder="Registration Reference *" className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => setDocFile(e.target.files?.[0] || null)} className="w-full text-xs text-slate-600" />
                    <textarea rows={2} placeholder="Additional notes for platform administrator" value={docNotes} onChange={(e) => setDocNotes(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    <button type="submit" disabled={uploading} className="min-h-[42px] px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">{uploading ? 'Uploading...' : 'Submit Verification'}</button>
                  </form>

                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">Verification Submissions</h3>
                    {verifications.length === 0 ? (
                      <p className="text-xs text-slate-500">No verification documents submitted yet.</p>
                    ) : (
                      verifications.map((v) => (
                        <div key={v.id} className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
                          <span>{v.document_type} ({v.registration_reference})</span>
                          <StatusBadge status={v.status} label={v.status_label} />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'notifications' && <NotificationPanel />}
          </>
        )}
      </div>
    </div>
  );
}
