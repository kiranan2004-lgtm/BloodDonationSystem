import { useId, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocations } from '../hooks/useLocations';
import { useKarnatakaGeolocation } from '../hooks/useKarnatakaGeolocation';
import { extractApiError } from '../services/api';
import { BLOOD_GROUPS } from '../utils/locations';
import ErrorMessage from '../components/ErrorMessage';

export default function RegisterPage() {
  const { register } = useAuth();
  const { districts, getCities, getCoordinates } = useLocations();
  const {
    coords: geoCoords,
    geoConsent,
    setGeoConsent,
    geoMessage,
    requestLocation,
    clearLocation,
  } = useKarnatakaGeolocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const paramRole = searchParams.get('role');
  const initialRole = ['DONOR', 'BLOOD_BANK', 'REQUESTER'].includes(paramRole) ? paramRole : 'REQUESTER';

  const [form, setForm] = useState({
    role: initialRole,
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
    phone: '',
    district: 'Bengaluru Urban',
    city: 'Bengaluru',
    locality: '',
    blood_group: 'O+',
    preferred_contact_method: 'IN_APP',
    is_available: false,
    notifications_enabled: false,
    consent_to_requests: false,
    location_discovery_enabled: true,
    // Blood Bank fields
    blood_bank_name: '',
    registration_number: '',
    license_authority: 'Karnataka SBTC',
    address: '',
    contact_phone: '',
    working_hours: 'Mon–Sat, 9:00 AM – 6:00 PM',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const formId = useId();
  const cities = getCities(form.district);

  const handleDistrictChange = (newDistrict) => {
    const cList = getCities(newDistrict);
    setForm((f) => ({ ...f, district: newDistrict, city: cList[0] || '' }));
  };

  const validate = () => {
    const errs = {};
    if (!form.full_name.trim()) errs.full_name = 'Full name is required.';
    if (!form.email.includes('@')) errs.email = 'Enter a valid email address.';
    if (form.password.length < 8) errs.password = 'Password must be at least 8 characters.';
    if (form.password !== form.confirm_password) errs.confirm_password = 'Passwords do not match.';
    if (form.role === 'DONOR' && !form.consent_to_requests) {
      errs.consent_to_requests = 'Explicit consent acknowledgment is required to register as a donor.';
    }
    if (form.role === 'BLOOD_BANK') {
      if (!form.blood_bank_name.trim()) errs.blood_bank_name = 'Blood bank organization name is required.';
      if (!form.registration_number.trim()) errs.registration_number = 'Registration / license number is required.';
      if (!form.address.trim()) errs.address = 'Blood bank address is required.';
      if (!form.contact_phone.trim()) errs.contact_phone = 'Official contact phone is required.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!validate()) return;
    setSubmitting(true);
    try {
      const payload = { ...form };
      const fallbackCoords = getCoordinates(form.district, form.city);
      if (geoCoords) {
        payload.latitude = geoCoords.latitude;
        payload.longitude = geoCoords.longitude;
      } else if (fallbackCoords) {
        payload.latitude = fallbackCoords[0];
        payload.longitude = fallbackCoords[1];
      }
      if (payload.role !== 'DONOR') {
        delete payload.blood_group;
        delete payload.preferred_contact_method;
        delete payload.is_available;
        delete payload.notifications_enabled;
        delete payload.consent_to_requests;
        delete payload.location_discovery_enabled;
      }
      if (payload.role !== 'BLOOD_BANK') {
        delete payload.blood_bank_name;
        delete payload.registration_number;
        delete payload.license_authority;
        delete payload.address;
        delete payload.contact_phone;
        delete payload.working_hours;
      }
      const createdUser = await register(payload);
      if (createdUser.role === 'BLOOD_BANK') {
        navigate('/dashboard/blood-bank', { replace: true });
      } else if (createdUser.role === 'DONOR') {
        navigate('/dashboard/donor', { replace: true });
      } else {
        navigate('/dashboard/requester', { replace: true });
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to complete registration.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-slate-900">Create Your LifeLink Account</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Choose your role as a Requester, Voluntary Donor, or Blood Bank Organization. Administrator accounts cannot be registered publicly.
        </p>

        <div className="mt-4">
          <ErrorMessage message={error} />
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
          <fieldset>
            <legend className="text-sm font-bold text-slate-900 mb-2">Select Your Role</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { value: 'REQUESTER', title: 'Requester', desc: 'Post blood requests & coordinate safely.' },
                { value: 'DONOR', title: 'Voluntary Donor', desc: 'Receive requests & blood bank invitations.' },
                { value: 'BLOOD_BANK', title: 'Blood Bank', desc: 'Coordinate donors & donation slots.' },
              ].map((opt) => (
                <label
                  key={opt.value}
                  htmlFor={`${formId}-role-${opt.value}`}
                  className={`flex items-start gap-2.5 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                    form.role === opt.value
                      ? 'border-red-600 bg-red-50/70'
                      : 'border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <input
                    id={`${formId}-role-${opt.value}`}
                    type="radio"
                    name="role"
                    value={opt.value}
                    checked={form.role === opt.value}
                    onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                    className="mt-1 accent-red-600"
                  />
                  <span>
                    <span className="block text-sm font-bold text-slate-900">{opt.title}</span>
                    <span className="block text-xs text-slate-600 mt-0.5">{opt.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor={`${formId}-name`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                {form.role === 'BLOOD_BANK' ? 'Coordinator Full Name' : 'Full Name'}{' '}
                <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id={`${formId}-name`}
                name="full_name"
                type="text"
                autoComplete="name"
                required
                value={form.full_name}
                onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                aria-invalid={Boolean(fieldErrors.full_name) || undefined}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
              {fieldErrors.full_name && <p className="mt-1 text-xs text-red-700">{fieldErrors.full_name}</p>}
            </div>

            <div>
              <label htmlFor={`${formId}-email`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                Email Address <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id={`${formId}-email`}
                name="email"
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                aria-invalid={Boolean(fieldErrors.email) || undefined}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
              {fieldErrors.email && <p className="mt-1 text-xs text-red-700">{fieldErrors.email}</p>}
            </div>

            <div>
              <label htmlFor={`${formId}-phone`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                Phone Number (Private)
              </label>
              <input
                id={`${formId}-phone`}
                name="phone"
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
            </div>

            <div>
              <label htmlFor={`${formId}-password`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                Password <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <div className="relative">
                <input
                  id={`${formId}-password`}
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  aria-invalid={Boolean(fieldErrors.password) || undefined}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-base"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.password && <p className="mt-1 text-xs text-red-700">{fieldErrors.password}</p>}
            </div>

            <div>
              <label htmlFor={`${formId}-confirm`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                Confirm Password <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id={`${formId}-confirm`}
                name="confirm_password"
                type="password"
                autoComplete="new-password"
                required
                value={form.confirm_password}
                onChange={(e) => setForm((f) => ({ ...f, confirm_password: e.target.value }))}
                aria-invalid={Boolean(fieldErrors.confirm_password) || undefined}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
              {fieldErrors.confirm_password && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.confirm_password}</p>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Karnataka Location (31 Districts)
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => requestLocation()}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  Use My Current Location
                </button>
                {geoCoords && (
                  <button
                    type="button"
                    onClick={clearLocation}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={geoConsent}
                onChange={(e) => setGeoConsent(e.target.checked)}
                className="h-3.5 w-3.5 accent-red-600"
              />
              I consent to browser location capture (or I will select my Karnataka district/city manually).
            </label>
            {geoMessage && <p className="text-xs text-amber-800">{geoMessage}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor={`${formId}-district`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Karnataka District *
                </label>
                <select
                  id={`${formId}-district`}
                  value={form.district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 py-2.5 text-base bg-white"
                >
                  {districts.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${formId}-city`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                  City / Town *
                </label>
                <input
                  id={`${formId}-city`}
                  list={`${formId}-city-options`}
                  required
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="Select or type city/town"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 py-2.5 text-base bg-white"
                />
                <datalist id={`${formId}-city-options`}>
                  {cities.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor={`${formId}-locality`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Locality / Area
                </label>
                <input
                  id={`${formId}-locality`}
                  value={form.locality}
                  onChange={(e) => setForm((f) => ({ ...f, locality: e.target.value }))}
                  placeholder="e.g. Indiranagar, Kuvempunagar"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 py-2.5 text-base bg-white"
                />
              </div>
            </div>
          </div>

          {form.role === 'DONOR' && (
            <div className="rounded-2xl border border-red-200 bg-red-50/50 p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Voluntary Donor Preferences &amp; Consent</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${formId}-bg`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Blood Group *
                  </label>
                  <select
                    id={`${formId}-bg`}
                    value={form.blood_group}
                    onChange={(e) => setForm((f) => ({ ...f, blood_group: e.target.value }))}
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 py-2.5 text-base bg-white"
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`${formId}-cm`} className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Preferred Contact Method
                  </label>
                  <select
                    id={`${formId}-cm`}
                    value={form.preferred_contact_method}
                    onChange={(e) => setForm((f) => ({ ...f, preferred_contact_method: e.target.value }))}
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3 py-2.5 text-base bg-white"
                  >
                    <option value="IN_APP">In-App Notification Only</option>
                    <option value="EMAIL">Email (Consent-based)</option>
                    <option value="PHONE">Phone (Consent-based)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_available}
                    onChange={(e) => setForm((f) => ({ ...f, is_available: e.target.checked }))}
                    className="mt-1 h-4 w-4 accent-red-600"
                  />
                  <span className="text-slate-700">
                    Mark me as <strong>currently available</strong> for voluntary donation discovery (optional).
                  </span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.notifications_enabled}
                    onChange={(e) => setForm((f) => ({ ...f, notifications_enabled: e.target.checked }))}
                    className="mt-1 h-4 w-4 accent-red-600"
                  />
                  <span className="text-slate-700">Enable matching blood request and blood bank invitation alerts.</span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.location_discovery_enabled}
                    onChange={(e) => setForm((f) => ({ ...f, location_discovery_enabled: e.target.checked }))}
                    className="mt-1 h-4 w-4 accent-red-600"
                  />
                  <span className="text-slate-700">Allow distance-based discovery near my approximate Karnataka city/locality (exact address stays private).</span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.consent_to_requests}
                    onChange={(e) => setForm((f) => ({ ...f, consent_to_requests: e.target.checked }))}
                    className="mt-1 h-4 w-4 accent-red-600"
                  />
                  <span className="text-slate-900 font-medium">
                    I explicitly consent to voluntary donor discovery and understand blood-group matching is preliminary only — licensed blood banks perform medical screening. *
                  </span>
                </label>
                {fieldErrors.consent_to_requests && (
                  <p className="text-xs font-medium text-red-700">{fieldErrors.consent_to_requests}</p>
                )}
              </div>
            </div>
          )}

          {form.role === 'BLOOD_BANK' && (
            <div className="rounded-2xl border border-red-200 bg-red-50/50 p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Blood Bank Organization Details</h2>
              <p className="text-xs text-slate-600">
                New blood bank organizations require administrator approval and license document verification before appearing in the public directory.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${formId}-bbname`} className="block text-sm font-semibold text-slate-800 mb-1">
                    Blood Bank Name *
                  </label>
                  <input
                    id={`${formId}-bbname`}
                    value={form.blood_bank_name}
                    onChange={(e) => setForm((f) => ({ ...f, blood_bank_name: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  />
                  {fieldErrors.blood_bank_name && <p className="mt-1 text-xs text-red-700">{fieldErrors.blood_bank_name}</p>}
                </div>
                <div>
                  <label htmlFor={`${formId}-bbreg`} className="block text-sm font-semibold text-slate-800 mb-1">
                    Registration / License No. *
                  </label>
                  <input
                    id={`${formId}-bbreg`}
                    value={form.registration_number}
                    onChange={(e) => setForm((f) => ({ ...f, registration_number: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  />
                  {fieldErrors.registration_number && <p className="mt-1 text-xs text-red-700">{fieldErrors.registration_number}</p>}
                </div>
                <div>
                  <label htmlFor={`${formId}-bbauth`} className="block text-sm font-semibold text-slate-800 mb-1">
                    Licensing Authority (SBTC / NBTC)
                  </label>
                  <input
                    id={`${formId}-bbauth`}
                    value={form.license_authority}
                    onChange={(e) => setForm((f) => ({ ...f, license_authority: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  />
                </div>
                <div>
                  <label htmlFor={`${formId}-bbphone`} className="block text-sm font-semibold text-slate-800 mb-1">
                    Official Desk Phone *
                  </label>
                  <input
                    id={`${formId}-bbphone`}
                    value={form.contact_phone}
                    onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  />
                  {fieldErrors.contact_phone && <p className="mt-1 text-xs text-red-700">{fieldErrors.contact_phone}</p>}
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={`${formId}-bbaddr`} className="block text-sm font-semibold text-slate-800 mb-1">
                    Centre Address *
                  </label>
                  <textarea
                    id={`${formId}-bbaddr`}
                    rows={2}
                    value={form.address}
                    onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  />
                  {fieldErrors.address && <p className="mt-1 text-xs text-red-700">{fieldErrors.address}</p>}
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 text-white font-bold text-sm hover:bg-red-700 disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-red-600 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
