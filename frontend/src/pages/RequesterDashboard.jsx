import { useCallback, useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Building2, ClipboardList, Flag, LayoutDashboard, MessageSquare, Navigation, PlusCircle } from 'lucide-react';
import api, { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLocations } from '../hooks/useLocations';
import { useKarnatakaGeolocation } from '../hooks/useKarnatakaGeolocation';
import { BLOOD_GROUPS, RADIUS_OPTIONS } from '../utils/locations';
import Sidebar from '../components/Sidebar';
import RequestCard from '../components/RequestCard';
import DonorCard from '../components/DonorCard';
import BloodBankCard from '../components/BloodBankCard';
import IndiaActivityMap from '../components/IndiaActivityMap';
import NotificationPanel from '../components/NotificationPanel';
import ConfirmationModal from '../components/ConfirmationModal';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';

export default function RequesterDashboard() {
  const { user, unreadCount, showToast, fetchPublicMeta } = useAuth();
  const { districts, getCities, getCoordinates } = useLocations();
  const {
    coords: geoCoords,
    geoConsent,
    setGeoConsent,
    geoStatus,
    geoMessage,
    requestLocation,
    clearLocation,
  } = useKarnatakaGeolocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('requests');
  const [requests, setRequests] = useState([]);
  const [bloodBanks, setBloodBanks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [nearbyMatchPanel, setNearbyMatchPanel] = useState(null);
  const [expandingRadius, setExpandingRadius] = useState(false);

  const [modalAction, setModalAction] = useState(null);
  const [editingRequest, setEditingRequest] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];
  const [form, setForm] = useState({
    blood_group: 'O+',
    units_required: 1,
    district: user?.district || 'Bengaluru Urban',
    city: user?.city || 'Bengaluru',
    locality: user?.locality || '',
    hospital_name: '',
    hospital_address: '',
    hospital_contact: '',
    contact_preference: 'IN_APP',
    required_date: todayStr,
    urgency: 'HIGH',
    description: '',
    search_radius_km: '25',
  });

  const [reportForm, setReportForm] = useState({ reason: 'SPAM', details: '', reported_request: '' });
  const formId = useId();

  const cities = getCities(form.district);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [reqRes, bbRes] = await Promise.all([api.get('/requests/'), api.get('/blood-banks/')]);
      setRequests(reqRes.data.results || reqRes.data || []);
      setBloodBanks(bbRes.data.results || bbRes.data || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load your blood requests.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const fallbackCoords = getCoordinates(form.district, form.city);
      const payload = {
        ...form,
        units_required: Number(form.units_required),
        latitude: geoCoords?.latitude ?? fallbackCoords?.[0],
        longitude: geoCoords?.longitude ?? fallbackCoords?.[1],
      };
      const res = await api.post('/requests/', payload);
      showToast(
        `Request created. ${res.data.matched_donors_notified ?? 0} consenting donor(s) notified.`,
        'success'
      );
      setNearbyMatchPanel({
        requestId: res.data.id,
        bloodGroup: res.data.blood_group,
        hospitalName: res.data.hospital_name,
        district: res.data.district,
        city: res.data.city,
        latitude: res.data.latitude,
        longitude: res.data.longitude,
        radiusKm: res.data.search_radius_km ?? form.search_radius_km,
        donors: res.data.nearby_donors || [],
        bloodBanks: res.data.nearby_blood_banks || [],
        expandSuggested: res.data.expand_radius_suggested,
      });
      setForm((f) => ({ ...f, hospital_name: '', hospital_address: '', hospital_contact: '', description: '' }));
      setActiveTab('requests');
      await fetchData();
      await fetchPublicMeta();
    } catch (err) {
      setError(extractApiError(err, 'Could not create blood request.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleExpandSearch = async (requestId, nextRadius) => {
    setExpandingRadius(true);
    try {
      const res = await api.post(`/requests/${requestId}/expand-search/`, { radius: nextRadius });
      setNearbyMatchPanel((prev) => ({
        ...(prev || {}),
        requestId,
        radiusKm: res.data.radius_km ?? 'all',
        donors: res.data.nearby_donors || [],
        bloodBanks: res.data.nearby_blood_banks || [],
        expandSuggested: res.data.expand_radius_suggested,
      }));
      showToast(
        res.data.newly_notified_count > 0
          ? `Expanded radius: notified ${res.data.newly_notified_count} additional donor(s).`
          : res.data.message || 'Search radius updated.',
        'info'
      );
      await fetchData();
    } catch (err) {
      setError(extractApiError(err, 'Unable to expand search radius.'));
    } finally {
      setExpandingRadius(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingRequest) return;
    try {
      await api.patch(`/requests/${editingRequest.id}/`, {
        hospital_address: editingRequest.hospital_address,
        hospital_contact: editingRequest.hospital_contact,
        urgency: editingRequest.urgency,
        required_date: editingRequest.required_date,
        description: editingRequest.description,
      });
      showToast('Blood request updated.', 'success');
      setEditingRequest(null);
      await fetchData();
    } catch (err) {
      setError(extractApiError(err, 'Could not update request.'));
    }
  };

  const executeModalConfirm = async () => {
    if (!modalAction) return;
    const { type, req } = modalAction;
    setModalAction(null);
    try {
      if (type === 'CANCEL') {
        await api.post(`/requests/${req.id}/cancel/`);
        showToast('Blood request cancelled.', 'info');
      } else if (type === 'RESOLVE') {
        await api.post(`/requests/${req.id}/resolve/`);
        showToast('Blood request marked as fulfilled.', 'success');
      }
      await fetchData();
      await fetchPublicMeta();
    } catch (err) {
      setError(extractApiError(err, 'Action failed.'));
    }
  };

  const handleContactBloodBank = async (bank) => {
    try {
      const res = await api.post('/communications/conversations/', {
        blood_bank: bank.id,
        subject: `Patient Blood Coordination — ${bank.name}`,
      });
      navigate(`/messages/${res.data.id}`);
    } catch (err) {
      setError(extractApiError(err, 'Could not open conversation with blood bank.'));
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/reports/', reportForm);
      showToast('Report submitted for administrator review.', 'success');
      setReportForm({ reason: 'SPAM', details: '', reported_request: '' });
    } catch (err) {
      setError(extractApiError(err, 'Failed to submit report.'));
    }
  };

  const filteredRequests = requests.filter((r) => !statusFilter || r.status === statusFilter);
  const activeCount = requests.filter((r) =>
    ['PENDING', 'SEARCHING', 'RESPONSES_RECEIVED', 'BLOOD_BANK_CONTACTED'].includes(r.status)
  ).length;
  const totalAccepted = requests.reduce((acc, r) => acc + (r.accepted_count || 0), 0);
  const totalBankChats = requests.reduce((acc, r) => acc + (r.blood_bank_conversations?.length || 0), 0);

  const sidebarItems = [
    { id: 'requests', label: 'My Requests', icon: ClipboardList, badge: activeCount },
    { id: 'create', label: 'Create Request', icon: PlusCircle },
    { id: 'bloodbanks', label: 'Verified Blood Banks', icon: Building2 },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'report', label: 'Report Issue', icon: Flag },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col lg:flex-row gap-6">
      <Sidebar
        items={sidebarItems}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setError('');
          setActiveTab(tab);
        }}
        roleLabel="Requester Portal"
      />

      <div className="flex-1 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <LayoutDashboard className="h-6 w-6 text-red-600" aria-hidden="true" />
              Requester Dashboard
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Post blood requests, track donor responses, and communicate with verified blood banks.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/messages')}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100"
            >
              <MessageSquare className="h-4 w-4 text-red-600" aria-hidden="true" />
              Messages
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              New Blood Request
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">Total Requests</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{requests.length}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">Active Requests</p>
            <p className="mt-1 text-2xl font-extrabold text-red-600">{activeCount}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">Donor Acceptances</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600">{totalAccepted}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">Blood Bank Responses</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{totalBankChats}</p>
          </div>
        </div>

        <ErrorMessage message={error} onRetry={fetchData} />

        {activeTab === 'create' && (
          <form onSubmit={handleCreateRequest} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
            <h2 className="text-lg font-bold text-slate-900">Create a Blood Request (Karnataka)</h2>
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
              Enter hospital coordination details only. Your personal home address and phone number are never shown publicly.
            </p>

            {/* Browser Location Consent for Nearest Donor Discovery */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={geoConsent}
                    onChange={(e) => setGeoConsent(e.target.checked)}
                    className="h-4 w-4 accent-red-600"
                  />
                  I consent to sharing my browser location to find the nearest donors &amp; blood banks (or I will select Karnataka district/city/locality below).
                </label>
                {geoMessage && (
                  <p className={`text-xs ${geoStatus === 'denied' || geoStatus === 'unavailable' ? 'text-amber-800 font-semibold' : 'text-slate-600'}`}>
                    {geoMessage}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => requestLocation()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                >
                  <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                  Use My Current Location
                </button>
                {geoCoords && (
                  <button type="button" onClick={clearLocation} className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold">
                    Clear GPS
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor={`${formId}-bg`} className="block text-sm font-semibold text-slate-800 mb-1">Blood Group *</label>
                <select
                  id={`${formId}-bg`}
                  value={form.blood_group}
                  onChange={(e) => setForm((f) => ({ ...f, blood_group: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${formId}-units`} className="block text-sm font-semibold text-slate-800 mb-1">Required Units *</label>
                <input
                  id={`${formId}-units`}
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={form.units_required}
                  onChange={(e) => setForm((f) => ({ ...f, units_required: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor={`${formId}-urgency`} className="block text-sm font-semibold text-slate-800 mb-1">Urgency *</label>
                <select
                  id={`${formId}-urgency`}
                  value={form.urgency}
                  onChange={(e) => setForm((f) => ({ ...f, urgency: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="CRITICAL">Critical</option>
                  <option value="HIGH">High</option>
                  <option value="MODERATE">Moderate</option>
                  <option value="LOW">Low (Planned)</option>
                </select>
              </div>
              <div>
                <label htmlFor={`${formId}-district`} className="block text-sm font-semibold text-slate-800 mb-1">Karnataka District *</label>
                <select
                  id={`${formId}-district`}
                  value={form.district}
                  onChange={(e) => {
                    const d = e.target.value;
                    const c = getCities(d)[0] || '';
                    setForm((f) => ({ ...f, district: d, city: c }));
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {districts.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${formId}-city`} className="block text-sm font-semibold text-slate-800 mb-1">City / Town *</label>
                <input
                  id={`${formId}-city`}
                  list={`${formId}-city-list`}
                  required
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
                <datalist id={`${formId}-city-list`}>
                  {cities.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor={`${formId}-locality`} className="block text-sm font-semibold text-slate-800 mb-1">Locality / Area</label>
                <input
                  id={`${formId}-locality`}
                  placeholder="e.g. Indiranagar, Jayanagar"
                  value={form.locality}
                  onChange={(e) => setForm((f) => ({ ...f, locality: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor={`${formId}-radius`} className="block text-sm font-semibold text-slate-800 mb-1">Initial Match Radius</label>
                <select
                  id={`${formId}-radius`}
                  value={form.search_radius_km}
                  onChange={(e) => setForm((f) => ({ ...f, search_radius_km: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {RADIUS_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${formId}-hosp`} className="block text-sm font-semibold text-slate-800 mb-1">Hospital Name *</label>
                <input
                  id={`${formId}-hosp`}
                  required
                  value={form.hospital_name}
                  onChange={(e) => setForm((f) => ({ ...f, hospital_name: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor={`${formId}-haddr`} className="block text-sm font-semibold text-slate-800 mb-1">Hospital Address</label>
                <input
                  id={`${formId}-haddr`}
                  value={form.hospital_address}
                  onChange={(e) => setForm((f) => ({ ...f, hospital_address: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor={`${formId}-hcontact`} className="block text-sm font-semibold text-slate-800 mb-1">Hospital Blood Bank Contact *</label>
                <input
                  id={`${formId}-hcontact`}
                  required
                  placeholder="Hospital desk phone"
                  value={form.hospital_contact}
                  onChange={(e) => setForm((f) => ({ ...f, hospital_contact: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor={`${formId}-date`} className="block text-sm font-semibold text-slate-800 mb-1">Required Date *</label>
                <input
                  id={`${formId}-date`}
                  type="date"
                  min={todayStr}
                  required
                  value={form.required_date}
                  onChange={(e) => setForm((f) => ({ ...f, required_date: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor={`${formId}-cpref`} className="block text-sm font-semibold text-slate-800 mb-1">Contact Preference</label>
                <select
                  id={`${formId}-cpref`}
                  value={form.contact_preference}
                  onChange={(e) => setForm((f) => ({ ...f, contact_preference: e.target.value }))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="IN_APP">In-App Messaging</option>
                  <option value="HOSPITAL_DESK">Hospital Blood Bank Desk</option>
                  <option value="EMAIL">Email (Approved Channels)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor={`${formId}-desc`} className="block text-sm font-semibold text-slate-800 mb-1">Optional Description</label>
              <textarea
                id={`${formId}-desc`}
                rows={3}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-red-600 text-white font-bold text-sm hover:bg-red-700 disabled:opacity-60"
            >
              {submitting ? 'Matching Donors...' : 'Submit Blood Request'}
            </button>
          </form>
        )}

        {activeTab === 'requests' && (
          <div className="space-y-4">
            {nearbyMatchPanel && (
              <section className="bg-white border border-red-200 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Nearest Karnataka Donors &amp; Verified Blood Banks ({nearbyMatchPanel.bloodGroup || 'Match'})
                    </h2>
                    <p className="text-xs text-slate-600">
                      Search radius: {nearbyMatchPanel.radiusKm === 'all' ? 'All Karnataka Districts' : `${nearbyMatchPanel.radiusKm} km`} around{' '}
                      {nearbyMatchPanel.city}, {nearbyMatchPanel.district}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {RADIUS_OPTIONS.map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        disabled={expandingRadius}
                        onClick={() => handleExpandSearch(nearbyMatchPanel.requestId, r.value)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          String(nearbyMatchPanel.radiusKm) === r.value
                            ? 'bg-red-600 text-white border-red-600'
                            : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                {nearbyMatchPanel.donors.length === 0 ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-3">
                    <span>No matching donors found nearby. Would you like to expand your search radius?</span>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleExpandSearch(nearbyMatchPanel.requestId, '50')} className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 font-bold">
                        Expand to 50 km
                      </button>
                      <button type="button" onClick={() => handleExpandSearch(nearbyMatchPanel.requestId, 'all')} className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold">
                        Search All Karnataka
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {nearbyMatchPanel.donors.map((d) => (
                      <DonorCard key={d.id} donor={d} />
                    ))}
                  </div>
                )}

                {nearbyMatchPanel.bloodBanks?.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Nearest Verified Blood Banks ({nearbyMatchPanel.bloodBanks.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {nearbyMatchPanel.bloodBanks.slice(0, 4).map((b) => (
                        <BloodBankCard key={b.id} bank={b} showActions={false} />
                      ))}
                    </div>
                  </div>
                )}

                <IndiaActivityMap
                  referenceLocation={
                    nearbyMatchPanel.latitude != null
                      ? {
                          latitude: nearbyMatchPanel.latitude,
                          longitude: nearbyMatchPanel.longitude,
                          label: nearbyMatchPanel.hospitalName || nearbyMatchPanel.city,
                        }
                      : null
                  }
                  showDistanceLines
                  markers={[
                    ...(nearbyMatchPanel.donors || []).map((d) => ({
                      latitude: d.latitude,
                      longitude: d.longitude,
                      type: 'DONOR',
                      distance_km: d.distance_km,
                      label: `${d.display_name} (${d.blood_group})`,
                      subtitle: `${d.city}, ${d.district}`,
                    })),
                    ...(nearbyMatchPanel.bloodBanks || []).map((b) => ({
                      latitude: b.latitude,
                      longitude: b.longitude,
                      type: 'BLOOD_BANK',
                      distance_km: b.distance_km,
                      label: b.name,
                      subtitle: `${b.city}, ${b.district}`,
                    })),
                  ]}
                  title="Nearby Karnataka Donors & Blood Banks Map"
                />
              </section>
            )}

            {editingRequest && (
              <form onSubmit={handleSaveEdit} className="bg-white border border-amber-300 rounded-2xl p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900">Edit Request — {editingRequest.hospital_name}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    value={editingRequest.hospital_contact}
                    onChange={(e) => setEditingRequest((r) => ({ ...r, hospital_contact: e.target.value }))}
                    placeholder="Hospital Contact"
                    className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="date"
                    min={todayStr}
                    value={editingRequest.required_date}
                    onChange={(e) => setEditingRequest((r) => ({ ...r, required_date: e.target.value }))}
                    className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={editingRequest.urgency}
                    onChange={(e) => setEditingRequest((r) => ({ ...r, urgency: e.target.value }))}
                    className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="CRITICAL">Critical</option>
                    <option value="HIGH">High</option>
                    <option value="MODERATE">Moderate</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={editingRequest.description}
                  onChange={(e) => setEditingRequest((r) => ({ ...r, description: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold">Save Changes</button>
                  <button type="button" onClick={() => setEditingRequest(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Cancel</button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">Your Blood Requests</h2>
              <select
                aria-label="Filter requests by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="min-h-[40px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm bg-white"
              >
                <option value="">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="SEARCHING">Searching</option>
                <option value="RESPONSES_RECEIVED">Responses Received</option>
                <option value="BLOOD_BANK_CONTACTED">Blood Bank Contacted</option>
                <option value="FULFILLED">Fulfilled</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="EXPIRED">Expired</option>
              </select>
            </div>

            {loading ? (
              <LoadingSpinner skeleton label="Loading requests..." />
            ) : filteredRequests.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No blood requests found"
                description="Click 'New Blood Request' to create a request and notify consenting donors."
              />
            ) : (
              <div className="space-y-4">
                {filteredRequests.map((req) => (
                  <div key={req.id} className="space-y-2">
                    <RequestCard
                      request={req}
                      role="REQUESTER"
                      onEdit={(r) => setEditingRequest({ ...r })}
                      onCancel={(r) => setModalAction({ type: 'CANCEL', req: r })}
                      onResolve={(r) => setModalAction({ type: 'RESOLVE', req: r })}
                      onOpenChat={(convId) => navigate(`/messages/${convId}`)}
                    />
                    {['PENDING', 'SEARCHING', 'MATCHING', 'RESPONSES_RECEIVED', 'BLOOD_BANK_CONTACTED'].includes(req.status) && (
                      <div className="flex flex-wrap items-center justify-end gap-2 px-1">
                        <button
                          type="button"
                          onClick={() => handleExpandSearch(req.id, '25')}
                          className="px-3 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          View Nearest Donors (25 km)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExpandSearch(req.id, '100')}
                          className="px-3 py-1 rounded-lg border border-red-300 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          Expand Radius (100 km)
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'bloodbanks' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Verified Blood Banks — Coordinate Directly</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {bloodBanks.map((b) => (
                <BloodBankCard
                  key={b.id}
                  bank={b}
                  onContact={handleContactBloodBank}
                  onViewDetails={() => navigate('/blood-banks')}
                />
              ))}
            </div>
          </div>
        )}

        {activeTab === 'notifications' && <NotificationPanel />}

        {activeTab === 'report' && (
          <form onSubmit={handleReportSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4 max-w-xl">
            <h2 className="text-lg font-bold text-slate-900">Report Suspicious Activity</h2>
            <select
              required
              value={reportForm.reported_request}
              onChange={(e) => setReportForm((f) => ({ ...f, reported_request: e.target.value }))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Select a request</option>
              {requests.map((r) => (
                <option key={r.id} value={r.id}>{r.blood_group} — {r.hospital_name} ({r.city})</option>
              ))}
            </select>
            <select
              value={reportForm.reason}
              onChange={(e) => setReportForm((f) => ({ ...f, reason: e.target.value }))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="SPAM">Spam or Automated Activity</option>
              <option value="INAPPROPRIATE_SOLICITATION">Payment / Commercial Solicitation</option>
              <option value="HARASSMENT">Harassment or Misconduct</option>
              <option value="OTHER">Other</option>
            </select>
            <textarea
              required
              rows={3}
              placeholder="Describe the incident..."
              value={reportForm.details}
              onChange={(e) => setReportForm((f) => ({ ...f, details: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button type="submit" className="min-h-[44px] px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">
              Submit Report
            </button>
          </form>
        )}
      </div>

      <ConfirmationModal
        isOpen={Boolean(modalAction)}
        title={modalAction?.type === 'CANCEL' ? 'Cancel Blood Request?' : 'Mark Blood Request as Fulfilled?'}
        message={
          modalAction?.type === 'CANCEL'
            ? 'Notified donors will receive a cancellation update and matching will stop.'
            : 'Notified donors will be informed that this request has been fulfilled.'
        }
        confirmLabel={modalAction?.type === 'CANCEL' ? 'Yes, Cancel Request' : 'Yes, Mark Fulfilled'}
        variant={modalAction?.type === 'CANCEL' ? 'danger' : 'success'}
        onConfirm={executeModalConfirm}
        onCancel={() => setModalAction(null)}
      />
    </div>
  );
}
