import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Calendar,
  Compass,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  PlusCircle,
  QrCode,
  Tent,
} from 'lucide-react';
import api, { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLocations } from '../hooks/useLocations';
import { useKarnatakaGeolocation } from '../hooks/useKarnatakaGeolocation';
import { RADIUS_OPTIONS } from '../utils/locations';
import BloodBankCard from '../components/BloodBankCard';
import FilterPanel from '../components/FilterPanel';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';
import IndiaActivityMap from '../components/IndiaActivityMap';
import AppointmentQRModal from '../components/AppointmentQRModal';

export default function BloodBanksPage() {
  const { user, showToast } = useAuth();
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

  const [districtFilter, setDistrictFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [localityFilter, setLocalityFilter] = useState('');
  const [query, setQuery] = useState('');
  const [radiusFilter, setRadiusFilter] = useState('50');
  const [searchScope, setSearchScope] = useState('nearby_districts');
  const [sortOrder, setSortOrder] = useState('nearest');
  const [viewMode, setViewMode] = useState('split');
  const [refLoc, setRefLoc] = useState(null);

  const [banks, setBanks] = useState([]);
  const [camps, setCamps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedBank, setSelectedBank] = useState(null);
  const [appointmentBank, setAppointmentBank] = useState(null);
  const [apptDatetime, setApptDatetime] = useState('');
  const [apptNotes, setApptNotes] = useState('');
  const [campQrModal, setCampQrModal] = useState(null);

  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    registration_number: '',
    license_authority: 'Karnataka SBTC',
    district: 'Bengaluru Urban',
    city: 'Bengaluru',
    locality: '',
    address: '',
    contact_phone: '',
    contact_email: '',
    working_hours: 'Mon–Sat, 9:00 AM – 6:00 PM',
  });
  const [submitting, setSubmitting] = useState(false);
  const formId = useId();

  const filterCities = useMemo(() => (districtFilter ? getCities(districtFilter) : []), [districtFilter, getCities]);

  const fetchBanksAndCamps = useCallback(
    async (overrideRadius = radiusFilter, overrideCoords = geoCoords) => {
      setLoading(true);
      setError('');
      try {
        const params = {
          sort: sortOrder,
          scope: overrideRadius === 'all' ? 'all_karnataka' : searchScope,
        };
        if (districtFilter) params.district = districtFilter;
        if (cityFilter.trim()) params.city = cityFilter.trim();
        if (localityFilter.trim()) params.locality = localityFilter.trim();
        if (query.trim()) params.q = query.trim();

        const useNearby = Boolean(overrideCoords || districtFilter || cityFilter.trim());
        if (overrideCoords) {
          params.latitude = overrideCoords.latitude;
          params.longitude = overrideCoords.longitude;
        }
        if (overrideRadius) {
          params.radius = overrideRadius;
        }

        const [bankRes, campRes] = await Promise.all([
          api.get(useNearby ? '/blood-banks/nearby/' : '/blood-banks/', { params }),
          api.get('/blood-banks/camps/', { params: { district: districtFilter, city: cityFilter.trim() } }),
        ]);

        const bPayload = bankRes.data || {};
        setBanks(bPayload.results || bPayload || []);
        setCamps(campRes.data.results || campRes.data || []);

        if (bPayload.reference_location) {
          setRefLoc({
            latitude: bPayload.reference_location.latitude,
            longitude: bPayload.reference_location.longitude,
            label: overrideCoords ? 'Your Current Location' : cityFilter || districtFilter,
          });
        } else if (districtFilter || cityFilter) {
          const fallbackCoords = getCoordinates(districtFilter, cityFilter);
          setRefLoc(
            fallbackCoords
              ? { latitude: fallbackCoords[0], longitude: fallbackCoords[1], label: cityFilter || districtFilter }
              : null
          );
        } else {
          setRefLoc(null);
        }
      } catch (err) {
        setError(extractApiError(err, 'Failed to fetch verified Karnataka blood banks and camps.'));
      } finally {
        setLoading(false);
      }
    },
    [cityFilter, districtFilter, geoCoords, getCoordinates, localityFilter, query, radiusFilter, searchScope, sortOrder]
  );

  useEffect(() => {
    fetchBanksAndCamps(radiusFilter, geoCoords);
  }, [fetchBanksAndCamps, radiusFilter, geoCoords]);

  const handleStartConversation = async (bank) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      const res = await api.post('/communications/conversations/', {
        blood_bank: bank.id,
        subject: `Inquiry — ${bank.name}`,
      });
      navigate(`/messages/${res.data.id}`);
    } catch (err) {
      setError(extractApiError(err, 'Could not start conversation with this blood bank.'));
    }
  };

  const handleRequestAppointment = async (e) => {
    e.preventDefault();
    if (!appointmentBank) return;
    try {
      await api.post('/communications/appointments/', {
        blood_bank: appointmentBank.id,
        proposed_datetime: new Date(apptDatetime).toISOString(),
        slot_notes: apptNotes,
      });
      showToast(`Appointment request sent to ${appointmentBank.name}.`, 'success');
      setAppointmentBank(null);
      setApptDatetime('');
      setApptNotes('');
    } catch (err) {
      setError(extractApiError(err, 'Unable to submit appointment request.'));
    }
  };

  const handleRegisterForCamp = async (camp) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      await api.post(`/blood-banks/camps/${camp.id}/register/`);
      showToast(`Registered for ${camp.title}!`, 'success');
      await fetchBanksAndCamps();
    } catch (err) {
      setError(extractApiError(err, 'Could not register for camp.'));
    }
  };

  const handleRegisterBank = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const coords = getCoordinates(form.district, form.city);
      const res = await api.post('/blood-banks/register/', {
        ...form,
        latitude: coords?.[0],
        longitude: coords?.[1],
      });
      showToast(res.data.message || 'Blood bank submitted for verification.', 'success');
      setShowRegisterForm(false);
    } catch (err) {
      setError(extractApiError(err, 'Failed to submit blood bank.'));
    } finally {
      setSubmitting(false);
    }
  };

  const markers = [
    ...banks.map((b) => ({
      latitude: b.latitude,
      longitude: b.longitude,
      type: 'BLOOD_BANK',
      distance_km: b.distance_km,
      label: b.name,
      subtitle: `${b.locality ? `${b.locality}, ` : ''}${b.city}, ${b.district} — ${b.contact_phone}`,
    })),
    ...camps.map((c) => ({
      latitude: c.latitude,
      longitude: c.longitude,
      type: 'CAMP',
      label: `Camp: ${c.title}`,
      subtitle: `${c.camp_date} • ${c.venue}`,
    })),
  ];

  const formCities = getCities(form.district);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-3 py-0.5 text-xs font-bold text-red-700">
            Karnataka Licensed Blood Centres
          </span>
          <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Verified Blood Bank Directory &amp; Camps</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Discover verified blood banks and upcoming voluntary donation camps across all 31 Karnataka districts with nearest-distance sorting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs" role="group" aria-label="View mode">
            {[
              { id: 'split', label: 'List & Map', icon: Compass },
              { id: 'list', label: 'List', icon: List },
              { id: 'map', label: 'Map', icon: MapIcon },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  viewMode === m.id ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <m.icon className="h-3.5 w-3.5" aria-hidden="true" />
                {m.label}
              </button>
            ))}
          </div>

          {user && (
            <button
              type="button"
              onClick={() => setShowRegisterForm((v) => !v)}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-red-600 text-white text-xs sm:text-sm font-bold hover:bg-red-700"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              {showRegisterForm ? 'Close Submission Form' : 'Submit a Blood Bank'}
            </button>
          )}
        </div>
      </div>

      {showRegisterForm && (
        <form onSubmit={handleRegisterBank} className="bg-white border border-red-200 rounded-2xl p-6 shadow-xs space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Submit Karnataka Blood Bank for Verification</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input required placeholder="Blood Bank Name *" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input required placeholder="Registration / License No. *" value={form.registration_number} onChange={(e) => setForm((f) => ({ ...f, registration_number: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Licensing Authority (KSBTC)" value={form.license_authority} onChange={(e) => setForm((f) => ({ ...f, license_authority: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <select aria-label="Karnataka District" value={form.district} onChange={(e) => { const d = e.target.value; const c = getCities(d)[0] || ''; setForm((f) => ({ ...f, district: d, city: c })); }} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
              {districts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <input aria-label="City or Town" list={`${formId}-fcities`} required placeholder="City / Town *" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white" />
            <datalist id={`${formId}-fcities`}>
              {formCities.map((c) => <option key={c} value={c} />)}
            </datalist>
            <input placeholder="Locality / Area" value={form.locality} onChange={(e) => setForm((f) => ({ ...f, locality: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input required placeholder="Contact Phone *" value={form.contact_phone} onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Working Hours" value={form.working_hours} onChange={(e) => setForm((f) => ({ ...f, working_hours: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input required placeholder="Address *" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} className="min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <button type="submit" disabled={submitting} className="min-h-[44px] px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">
            {submitting ? 'Submitting...' : 'Submit for Approval'}
          </button>
        </form>
      )}

      {/* GPS Consent Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
            <input type="checkbox" checked={geoConsent} onChange={(e) => setGeoConsent(e.target.checked)} className="h-4 w-4 accent-red-600" />
            Use my browser location (optional) to find the nearest verified blood banks in Karnataka.
          </label>
          {geoMessage && (
            <p className={`text-xs ${geoStatus === 'denied' || geoStatus === 'unavailable' ? 'text-amber-800 font-semibold' : 'text-slate-600'}`}>
              {geoMessage}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => requestLocation()} className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800">
            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
            Use My Current Location
          </button>
          {geoCoords && (
            <button type="button" onClick={clearLocation} className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">
              Clear
            </button>
          )}
        </div>
      </div>

      <FilterPanel
        onSubmit={() => fetchBanksAndCamps(radiusFilter, geoCoords)}
        onReset={() => {
          setDistrictFilter('');
          setCityFilter('');
          setLocalityFilter('');
          setQuery('');
          setRadiusFilter('50');
          setSortOrder('nearest');
          clearLocation();
        }}
        submitLabel="Filter Directory"
      >
        <div className="min-w-[160px] flex-1">
          <label htmlFor={`${formId}-fdist`} className="block text-xs font-bold text-slate-700 mb-1">Karnataka District</label>
          <select
            id={`${formId}-fdist`}
            value={districtFilter}
            onChange={(e) => {
              setDistrictFilter(e.target.value);
              setCityFilter('');
            }}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">All 31 Districts</option>
            {districts.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>

        <div className="min-w-[140px] flex-1">
          <label htmlFor={`${formId}-fcity`} className="block text-xs font-bold text-slate-700 mb-1">City / Town</label>
          <input
            id={`${formId}-fcity`}
            list={`${formId}-fcity-list`}
            type="search"
            placeholder="e.g. Bengaluru, Mysuru"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <datalist id={`${formId}-fcity-list`}>
            {filterCities.map((c) => <option key={c} value={c} />)}
          </datalist>
        </div>

        <div className="min-w-[130px] flex-1">
          <label htmlFor={`${formId}-frad`} className="block text-xs font-bold text-slate-700 mb-1">Radius</label>
          <select id={`${formId}-frad`} value={radiusFilter} onChange={(e) => setRadiusFilter(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
            {RADIUS_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>

        <div className="min-w-[150px] flex-1">
          <label htmlFor={`${formId}-fscope`} className="block text-xs font-bold text-slate-700 mb-1">District Scope</label>
          <select
            id={`${formId}-fscope`}
            value={searchScope}
            onChange={(e) => {
              setSearchScope(e.target.value);
              if (e.target.value === 'all_karnataka') setRadiusFilter('all');
            }}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="nearby_districts">Include Nearby Districts</option>
            <option value="strict_district">Current District Only</option>
            <option value="all_karnataka">All 31 Districts</option>
          </select>
        </div>

        <div className="min-w-[130px] flex-1">
          <label htmlFor={`${formId}-fsort`} className="block text-xs font-bold text-slate-700 mb-1">Sort By</label>
          <select id={`${formId}-fsort`} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="nearest">Nearest First</option>
            <option value="farthest">Farthest First</option>
          </select>
        </div>

        <div className="min-w-[150px] flex-1">
          <label htmlFor={`${formId}-fq`} className="block text-xs font-bold text-slate-700 mb-1">Blood Bank Name</label>
          <input id={`${formId}-fq`} type="search" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
      </FilterPanel>

      <ErrorMessage message={error} onRetry={() => fetchBanksAndCamps(radiusFilter, geoCoords)} />

      {selectedBank && (
        <div className="bg-white border border-red-200 rounded-2xl p-6 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{selectedBank.name}</h2>
              <p className="text-xs text-slate-500">{selectedBank.address} • {selectedBank.working_hours}</p>
            </div>
            <button type="button" onClick={() => setSelectedBank(null)} className="text-xs font-bold text-slate-600 hover:text-slate-900 px-2 py-1 rounded-lg border border-slate-200">Close</button>
          </div>
          {Array.isArray(selectedBank.appointment_options) && selectedBank.appointment_options.length > 0 && (
            <p className="text-sm text-slate-700"><strong>Appointment Slots:</strong> {selectedBank.appointment_options.join(' | ')}</p>
          )}
        </div>
      )}

      {appointmentBank && (
        <form onSubmit={handleRequestAppointment} className="bg-white border border-red-200 rounded-2xl p-6 shadow-sm space-y-4 max-w-xl">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-red-600" aria-hidden="true" />
              Request Appointment — {appointmentBank.name}
            </h2>
            <button type="button" onClick={() => setAppointmentBank(null)} className="text-xs font-semibold text-slate-500 hover:text-slate-800">Cancel</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="datetime-local" required value={apptDatetime} onChange={(e) => setApptDatetime(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="e.g. Morning slot preferred" value={apptNotes} onChange={(e) => setApptNotes(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="min-h-[42px] px-5 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700">Send Appointment Request</button>
        </form>
      )}

      {viewMode !== 'list' && (
        <IndiaActivityMap
          markers={markers}
          referenceLocation={refLoc}
          showDistanceLines={Boolean(refLoc)}
          title="Verified Blood Banks & Donation Camps Across Karnataka"
        />
      )}

      {viewMode !== 'map' && (
        loading ? (
          <LoadingSpinner skeleton label="Loading verified Karnataka blood banks..." />
        ) : banks.length === 0 ? (
          <div className="bg-white border border-red-200 rounded-2xl p-6 text-center space-y-3">
            <EmptyState
              icon={Building2}
              title="No verified blood banks found in this radius"
              description="Try expanding your search radius or clearing district filters to view all verified Karnataka blood banks."
            />
            {radiusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setRadiusFilter('all')}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700"
              >
                Show All Verified Blood Banks in Karnataka
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {banks.map((b) => (
              <BloodBankCard
                key={b.id}
                bank={b}
                onViewDetails={setSelectedBank}
                onContact={user && (user.role === 'DONOR' || user.role === 'REQUESTER') ? handleStartConversation : undefined}
                onRequestAppointment={user?.role === 'DONOR' ? (bank) => setAppointmentBank(bank) : undefined}
              />
            ))}
          </div>
        )
      )}

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Tent className="h-5 w-5 text-red-600" aria-hidden="true" />
          <h2 className="text-2xl font-extrabold text-slate-900">Upcoming Voluntary Blood Donation Camps</h2>
        </div>
        {camps.length === 0 ? (
          <EmptyState icon={Tent} title="No upcoming donation camps" description="Check back soon for community drives by verified Karnataka blood banks." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {camps.map((c) => (
              <article key={c.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{c.title}</h3>
                    <p className="text-xs text-slate-500">{c.blood_bank_name}</p>
                  </div>
                  <span className="rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-xs font-bold text-red-800">
                    {c.camp_date}
                  </span>
                </div>
                <p className="text-sm text-slate-600">{c.description}</p>
                <p className="text-xs text-slate-600 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {c.venue} ({c.locality ? `${c.locality}, ` : ''}{c.city}, {c.district}) • {c.start_time.slice(0, 5)} – {c.end_time.slice(0, 5)}
                </p>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-600">
                    Registered: {c.registered_count} / {c.capacity}
                  </span>
                  {user?.role === 'DONOR' && (
                    c.my_registration && c.my_registration.status !== 'CANCELLED' ? (
                      <button
                        type="button"
                        onClick={() => setCampQrModal({ camp: c, reg: c.my_registration })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                      >
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        Registered (View QR)
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRegisterForCamp(c)}
                        className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700"
                      >
                        Register for Camp
                      </button>
                    )
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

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
