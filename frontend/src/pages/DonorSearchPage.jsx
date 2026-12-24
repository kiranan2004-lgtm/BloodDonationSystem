import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  List,
  Map as MapIcon,
  Navigation,
  Search,
  ShieldAlert,
} from 'lucide-react';
import api, { extractApiError } from '../services/api';
import { useLocations } from '../hooks/useLocations';
import { useKarnatakaGeolocation } from '../hooks/useKarnatakaGeolocation';
import { BLOOD_GROUPS, RADIUS_OPTIONS } from '../utils/locations';
import DonorCard from '../components/DonorCard';
import IndiaActivityMap from '../components/IndiaActivityMap';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';

export default function DonorSearchPage() {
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

  const [bloodGroup, setBloodGroup] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [localityFilter, setLocalityFilter] = useState('');
  const [radiusFilter, setRadiusFilter] = useState('25');
  const [searchScope, setSearchScope] = useState('nearby_districts');
  const [sortOrder, setSortOrder] = useState('nearest');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [viewMode, setViewMode] = useState('split'); // split | list | map
  const [page, setPage] = useState(1);

  const [donors, setDonors] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const [emptyPrompt, setEmptyPrompt] = useState('');
  const [refLoc, setRefLoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const cityInputRef = useRef(null);
  const formId = useId();
  const districtCities = useMemo(() => (districtFilter ? getCities(districtFilter) : []), [districtFilter, getCities]);

  const fetchDonors = useCallback(
    async (targetPage = page, overrideRadius = radiusFilter, overrideCoords = geoCoords) => {
      setLoading(true);
      setError('');
      try {
        const params = {
          available_only: availableOnly,
          sort: sortOrder,
          scope: overrideRadius === 'all' ? 'all_karnataka' : searchScope,
          page: targetPage,
        };
        if (bloodGroup) params.blood_group = bloodGroup;
        if (districtFilter) params.district = districtFilter;
        if (cityFilter.trim()) params.city = cityFilter.trim();
        if (localityFilter.trim()) params.locality = localityFilter.trim();

        const useNearbyEndpoint = Boolean(overrideCoords || districtFilter || cityFilter.trim());
        if (overrideCoords) {
          params.latitude = overrideCoords.latitude;
          params.longitude = overrideCoords.longitude;
        }
        if (overrideRadius) {
          params.radius = overrideRadius;
        }

        const endpoint = useNearbyEndpoint ? '/donors/nearby/' : '/donors/';
        const res = await api.get(endpoint, { params });
        const payload = res.data || {};
        setDonors(payload.results || payload || []);
        setTotalCount(payload.count ?? (payload.results?.length || 0));
        setHasNext(Boolean(payload.next));
        setHasPrev(Boolean(payload.previous));
        setEmptyPrompt(payload.empty_prompt || '');

        if (payload.reference_location) {
          setRefLoc({
            latitude: payload.reference_location.latitude,
            longitude: payload.reference_location.longitude,
            label: overrideCoords
              ? 'Your Current Location'
              : `${localityFilter ? `${localityFilter}, ` : ''}${cityFilter || districtFilter}`,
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
        setError(extractApiError(err, 'Failed to load Karnataka donor directory.'));
      } finally {
        setLoading(false);
      }
    },
    [availableOnly, bloodGroup, cityFilter, districtFilter, geoCoords, getCoordinates, localityFilter, page, radiusFilter, searchScope, sortOrder]
  );

  useEffect(() => {
    fetchDonors(page, radiusFilter, geoCoords);
  }, [fetchDonors, page, radiusFilter, geoCoords]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchDonors(1, radiusFilter, geoCoords);
  };

  const handleExpandRadius = (nextRadius) => {
    setRadiusFilter(nextRadius);
    setPage(1);
  };

  const markers = donors.map((d) => ({
    latitude: d.latitude,
    longitude: d.longitude,
    type: 'DONOR',
    distance_km: d.distance_km,
    label: `${d.display_name} (${d.blood_group})`,
    subtitle: `${d.locality ? `${d.locality}, ` : ''}${d.city}, ${d.district}`,
  }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-3 py-0.5 text-xs font-bold text-red-700">
            Karnataka District &amp; Nearest-Donor Discovery
          </span>
          <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Search Voluntary Blood Donors Across Karnataka</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Find consenting voluntary donors by Karnataka district, city/town, locality, or approximate distance. Exact donor home addresses and private phones are never shown publicly.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs" role="group" aria-label="View mode">
          {[
            { id: 'split', label: 'List & Map', icon: Compass },
            { id: 'list', label: 'List View', icon: List },
            { id: 'map', label: 'Map View', icon: MapIcon },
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
      </div>

      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-950">
        <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong>Preliminary Discovery Filter Only:</strong> Distance and blood-group matching are search aids only and do not establish transfusion compatibility or medical eligibility. All testing and transfusions must be handled by licensed blood banks.
        </p>
      </div>

      <div role="search">
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          {/* Browser Location Consent Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="space-y-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={geoConsent}
                  onChange={(e) => setGeoConsent(e.target.checked)}
                  className="h-4 w-4 accent-red-600"
                />
                I consent to using my browser location to compute distances to nearby Karnataka donors and blood banks.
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
                onClick={() => requestLocation(() => setPage(1))}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                Use My Current Location
              </button>
              {geoCoords && (
                <button
                  type="button"
                  onClick={() => {
                    clearLocation();
                    setPage(1);
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Clear GPS
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5 items-end">
            <div>
              <label htmlFor={`${formId}-bg`} className="block text-xs font-bold text-slate-700 mb-1">
                Blood Group
              </label>
              <select
                id={`${formId}-bg`}
                value={bloodGroup}
                onChange={(e) => {
                  setBloodGroup(e.target.value);
                  setPage(1);
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">All Blood Groups</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${formId}-dist`} className="block text-xs font-bold text-slate-700 mb-1">
                Karnataka District
              </label>
              <select
                id={`${formId}-dist`}
                value={districtFilter}
                onChange={(e) => {
                  setDistrictFilter(e.target.value);
                  setCityFilter('');
                  setPage(1);
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">All 31 Karnataka Districts</option>
                {districts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${formId}-city`} className="block text-xs font-bold text-slate-700 mb-1">
                City / Town
              </label>
              <input
                ref={cityInputRef}
                id={`${formId}-city`}
                list={`${formId}-city-list`}
                type="search"
                placeholder="e.g. Bengaluru, Mysuru"
                value={cityFilter}
                onChange={(e) => {
                  setCityFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <datalist id={`${formId}-city-list`}>
                {districtCities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor={`${formId}-loc`} className="block text-xs font-bold text-slate-700 mb-1">
                Locality / Area
              </label>
              <input
                id={`${formId}-loc`}
                placeholder="e.g. Indiranagar"
                value={localityFilter}
                onChange={(e) => {
                  setLocalityFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor={`${formId}-rad`} className="block text-xs font-bold text-slate-700 mb-1">
                Distance Radius
              </label>
              <select
                id={`${formId}-rad`}
                value={radiusFilter}
                onChange={(e) => {
                  setRadiusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {RADIUS_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${formId}-scope`} className="block text-xs font-bold text-slate-700 mb-1">
                District Scope
              </label>
              <select
                id={`${formId}-scope`}
                value={searchScope}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchScope(val);
                  if (val === 'all_karnataka') {
                    setRadiusFilter('all');
                  }
                  setPage(1);
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="nearby_districts">Include Nearby Districts</option>
                <option value="strict_district">Current District Only</option>
                <option value="all_karnataka">All 31 Karnataka Districts</option>
              </select>
            </div>

            <div>
              <label htmlFor={`${formId}-sort`} className="block text-xs font-bold text-slate-700 mb-1">
                Sort Order
              </label>
              <select
                id={`${formId}-sort`}
                value={sortOrder}
                onChange={(e) => {
                  setSortOrder(e.target.value);
                  setPage(1);
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="nearest">Nearest First</option>
                <option value="farthest">Farthest First</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <label htmlFor={`${formId}-avail`} className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                id={`${formId}-avail`}
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => {
                  setAvailableOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 accent-red-700"
              />
              Available donors only
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBloodGroup('');
                  setDistrictFilter('');
                  setCityFilter('');
                  setLocalityFilter('');
                  setRadiusFilter('25');
                  setSortOrder('nearest');
                  setAvailableOnly(true);
                  clearLocation();
                  setPage(1);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Reset All
              </button>
              <button
                type="submit"
                className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-red-700 px-5 py-2 text-sm font-bold text-white hover:bg-red-800"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                Search Karnataka Donors
              </button>
            </div>
          </div>
        </form>
      </div>

      <ErrorMessage message={error} onRetry={() => fetchDonors(page, radiusFilter, geoCoords)} />

      {!loading && donors.length === 0 && (
        <div className="bg-white border border-red-200 rounded-2xl p-6 text-center space-y-4 shadow-xs">
          <EmptyState
            title="No matching donors found nearby"
            description={
              emptyPrompt ||
              'No matching donors found nearby. Would you like to expand your search radius across Karnataka districts?'
            }
          />
          <div className="flex flex-wrap justify-center gap-2">
            {radiusFilter !== '25' && (
              <button type="button" onClick={() => handleExpandRadius('25')} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold hover:bg-slate-100">
                Expand to 25 km
              </button>
            )}
            {radiusFilter !== '50' && (
              <button type="button" onClick={() => handleExpandRadius('50')} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold hover:bg-slate-100">
                Expand to 50 km
              </button>
            )}
            {radiusFilter !== '100' && (
              <button type="button" onClick={() => handleExpandRadius('100')} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold hover:bg-slate-100">
                Expand to 100 km
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDistrictFilter('');
                setCityFilter('');
                setLocalityFilter('');
                handleExpandRadius('all');
              }}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700"
            >
              Search All 31 Karnataka Districts
            </button>
          </div>
        </div>
      )}

      {viewMode !== 'list' && (
        <IndiaActivityMap
          markers={markers}
          referenceLocation={refLoc}
          showDistanceLines={Boolean(refLoc)}
          title={`Karnataka Voluntary Donors Map (${totalCount} listed)`}
        />
      )}

      {viewMode !== 'map' && (
        loading ? (
          <LoadingSpinner skeleton label="Loading nearby Karnataka donors..." />
        ) : donors.length > 0 ? (
          <>
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Showing {donors.length} of {totalCount} opted-in consenting donor(s)</span>
              {refLoc && <span>Reference: <strong>{refLoc.label}</strong></span>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {donors.map((donor) => (
                <DonorCard key={donor.id} donor={donor} />
              ))}
            </div>
            {(hasPrev || hasNext) && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </button>
                <span className="text-xs font-semibold text-slate-600">Page {page}</span>
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:opacity-40"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        ) : null
      )}
    </div>
  );
}
