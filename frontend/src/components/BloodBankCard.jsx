import { Building2, Calendar, Clock, MapPin, MessageSquare, Navigation, Phone } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { formatDistanceKm } from '../utils/locations';

export default function BloodBankCard({
  bank,
  onViewDetails,
  onContact,
  onRequestAppointment,
  showActions = true,
}) {
  const distanceLabel = formatDistanceKm(bank.distance_km);

  return (
    <article className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:border-slate-300 transition-colors flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-700 shrink-0">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{bank.name}</h3>
              <p className="text-xs text-slate-500">
                Reg: {bank.registration_number} {bank.license_authority ? `• ${bank.license_authority}` : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <StatusBadge status={bank.verification_status} label={bank.verification_label} />
            {distanceLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                <Navigation className="h-3 w-3" aria-hidden="true" />
                {distanceLabel}
              </span>
            )}
          </div>
        </div>

        <div className="text-sm text-slate-700 space-y-1.5">
          <p className="flex items-start gap-2">
            <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {bank.address} ({bank.locality ? `${bank.locality}, ` : ''}{bank.city}, {bank.district})
            </span>
          </p>
          <p className="flex items-center gap-2 text-xs text-slate-600">
            <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Hours: {bank.working_hours || 'Contact centre for hours'}</span>
          </p>
          <p className="flex items-center gap-2 text-xs text-slate-600">
            <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>{bank.contact_phone}</span>
          </p>
        </div>

        {Array.isArray(bank.services) && bank.services.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {bank.services.slice(0, 3).map((srv) => (
              <span
                key={srv}
                className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
              >
                {srv}
              </span>
            ))}
          </div>
        )}

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
          <strong>Availability Note:</strong>{' '}
          {bank.authorized_availability_summary || bank.stock_status_note}
        </div>
      </div>

      {showActions && (
        <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
          {onViewDetails && (
            <button
              type="button"
              onClick={() => onViewDetails(bank)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              View Details
            </button>
          )}
          {onContact && bank.has_messaging_account && (
            <button
              type="button"
              onClick={() => onContact(bank)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Contact Blood Bank
            </button>
          )}
          {onRequestAppointment && bank.verification_status === 'VERIFIED' && (
            <button
              type="button"
              onClick={() => onRequestAppointment(bank)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50"
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Request Appointment
            </button>
          )}
        </div>
      )}
    </article>
  );
}
