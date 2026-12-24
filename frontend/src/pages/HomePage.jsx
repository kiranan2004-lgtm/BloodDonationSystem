import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  HeartPulse,
  MapPin,
  MessageSquare,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import IndiaActivityMap from '../components/IndiaActivityMap';
import { getCoordinatesForLocation } from '../utils/locations';

export default function HomePage() {
  const { publicMeta, user } = useAuth();
  const { t } = useLanguage();
  const stats = publicMeta.stats || {};
  const cityActivity = publicMeta.city_activity || [];
  const featuredBanks = publicMeta.featured_blood_banks || [];

  const mapMarkers = cityActivity
    .map((c) => {
      const coords = getCoordinatesForLocation(publicMeta.locations, '', c.city);
      if (!coords) return null;
      return {
        latitude: coords[0],
        longitude: coords[1],
        type: 'REQUEST',
        label: `${c.city}, Karnataka`,
        subtitle: `${c.request_count} blood request(s) recorded`,
      };
    })
    .filter(Boolean);

  const statItems = [
    { label: 'Registered Donors', value: stats.total_donors ?? 0, icon: Users },
    { label: 'Available Voluntary Donors', value: stats.available_donors ?? 0, icon: HeartPulse },
    { label: 'Verified Blood Banks', value: stats.verified_blood_banks ?? 0, icon: Building2 },
    { label: 'Cities Covered', value: stats.cities_covered ?? 0, icon: MapPin },
    { label: 'Completed Appointments', value: stats.completed_appointments ?? 0, icon: Calendar },
    { label: 'Total Requests Posted', value: stats.total_requests ?? 0, icon: Activity },
  ];

  const steps = [
    {
      step: '01',
      title: 'Consent-First Onboarding',
      desc: 'Donors, Requesters, and Licensed Blood Banks register with verified roles and explicit consent controls.',
    },
    {
      step: '02',
      title: 'Preliminary Matching & Requests',
      desc: 'Requests filter opted-in donors by blood group and city/district without exposing private home addresses.',
    },
    {
      step: '03',
      title: 'Blood Bank Coordination & Chat',
      desc: 'Verified blood banks send invitations, message opted-in donors in real time, and propose screening slots.',
    },
    {
      step: '04',
      title: 'QR Check-In & Clinical Screening',
      desc: 'Donors confirm appointments, check in via QR pass, and undergo official screening at licensed blood banks.',
    },
  ];

  const dashboardRoute =
    user?.role === 'ADMIN'
      ? '/dashboard/admin'
      : user?.role === 'BLOOD_BANK'
      ? '/dashboard/blood-bank'
      : user?.role === 'DONOR'
      ? '/dashboard/donor'
      : '/dashboard/requester';

  return (
    <div>
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-red-50 border border-red-200 px-3.5 py-1 text-xs font-bold text-red-700 uppercase tracking-wide">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {t('heroBadge')}
            </span>
            <h1 className="mt-5 text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {t('heroTitle')}
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
              {t('heroSubtitle')}
            </p>
            <p className="mt-4 inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
              LifeLink is a portfolio demonstration. Sample records are for testing only. This platform is not an
              emergency medical service.
            </p>
            <div className="mt-8 flex flex-wrap gap-3.5">
              <Link
                to="/donors"
                className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-red-600 text-white font-bold text-sm hover:bg-red-700 shadow-sm transition-colors"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                {t('ctaSearchDonors')}
              </Link>
              <Link
                to={user ? dashboardRoute : '/register?role=DONOR'}
                className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl border border-slate-300 bg-white text-slate-800 font-bold text-sm hover:bg-slate-50 transition-colors"
              >
                <UserPlus className="h-4 w-4 text-red-600" aria-hidden="true" />
                {user ? t('ctaGoDashboard') : t('ctaBecomeDonor')}
              </Link>
              <Link
                to="/blood-banks"
                className="inline-flex items-center gap-2 min-h-[48px] px-5 py-3 rounded-xl border border-red-200 bg-red-50 text-red-800 font-bold text-sm hover:bg-red-100 transition-colors"
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                {t('ctaExploreBanks')}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="rounded-xl bg-white border border-slate-200 p-5 flex items-center gap-4">
                <svg
                  role="img"
                  aria-label="Voluntary blood donation coordination illustration"
                  viewBox="0 0 80 80"
                  className="h-16 w-16 shrink-0"
                >
                  <rect width="80" height="80" rx="16" fill="#FEF2F2" />
                  <path
                    d="M40 16C40 16 24 34 24 46C24 54.8 31.2 62 40 62C48.8 62 56 54.8 56 46C56 34 40 16 40 16Z"
                    fill="#DC2626"
                  />
                  <path d="M36 42H44M40 38V46" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
                </svg>
                <div>
                  <h2 className="text-base font-bold text-slate-900">{t('medicalSafetyTitle')}</h2>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Authorized messaging, QR appointment check-in, donation camps, and component expiry tracking.
                  </p>
                </div>
              </div>

              <ul className="space-y-2.5 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Preliminary discovery filter only — medical eligibility &amp; inventory release remain with licensed clinicians.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <MessageSquare className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Private donor phone numbers and home addresses are never publicly exposed.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Multilingual UI: English, हिन्दी, ಕನ್ನಡ, தமிழ், తెలుగు.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="stats-heading" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-6">
          <h2 id="stats-heading" className="text-2xl font-extrabold text-slate-900">
            {t('metricsTitle')}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Real-time statistics queried directly from the LifeLink database.
          </p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {statItems.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                <Icon className="h-5 w-5 text-red-600" aria-hidden="true" />
                <p className="mt-3 text-2xl font-extrabold text-slate-900">{item.value}</p>
                <p className="mt-1 text-xs font-medium text-slate-500">{item.label}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="how-heading" className="bg-white border-y border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 id="how-heading" className="text-2xl font-extrabold text-slate-900">
            {t('howTitle')}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            End-to-end coordination from request creation to licensed blood bank appointment completion.
          </p>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {steps.map((s) => (
              <div key={s.step} className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <span className="inline-block rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white">
                  Step {s.step}
                </span>
                <h3 className="mt-3 text-base font-bold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-extrabold text-slate-900">Verified Blood Banks</h2>
            <Link to="/blood-banks" className="inline-flex items-center gap-1 text-sm font-bold text-red-600 hover:underline">
              View Directory &amp; Camps
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          {featuredBanks.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-500">
              Verified blood bank entries will appear here once approved by administrators.
            </div>
          ) : (
            <div className="space-y-3">
              {featuredBanks.map((bank) => (
                <div key={bank.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{bank.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {bank.city}, {bank.state} • {bank.working_hours}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    Verified
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          <IndiaActivityMap markers={mapMarkers} title="Active District & City Demand Across Karnataka" />
        </div>
      </section>
    </div>
  );
}
