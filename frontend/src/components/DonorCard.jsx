import { MapPin, Navigation, ShieldCheck } from 'lucide-react';
import BloodGroupBadge from './BloodGroupBadge';
import StatusBadge from './StatusBadge';
import { formatDistanceKm } from '../utils/locations';

export default function DonorCard({ donor }) {
  const distanceLabel = formatDistanceKm(donor.distance_km);

  return (
    <article className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">{donor.display_name}</h3>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>
                {donor.locality ? `${donor.locality}, ` : ''}
                {donor.city}, {donor.district}
              </span>
            </p>
          </div>
          <BloodGroupBadge bloodGroup={donor.blood_group} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {distanceLabel && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-xs font-bold text-red-700">
              <Navigation className="h-3 w-3" aria-hidden="true" />
              {distanceLabel}
            </span>
          )}
          <StatusBadge
            status={donor.verification_status}
            label={donor.verification_label || donor.verification_status}
          />
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              donor.is_available
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            {donor.is_available ? 'Voluntarily Available' : 'Currently Unavailable'}
          </span>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
          Preferred: {donor.preferred_contact_method}
        </span>
        <span>Private contact protected</span>
      </div>
    </article>
  );
}
