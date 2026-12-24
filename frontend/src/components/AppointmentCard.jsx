import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, QrCode, RefreshCw, ThumbsDown, XCircle } from 'lucide-react';
import BloodGroupBadge from './BloodGroupBadge';
import StatusBadge from './StatusBadge';
import AppointmentQRModal from './AppointmentQRModal';

export default function AppointmentCard({
  appointment,
  role = 'DONOR',
  onConfirm,
  onDecline,
  onReschedule,
  onCancel,
  onComplete,
}) {
  const [qrOpen, setQrOpen] = useState(false);
  const isFinal = ['COMPLETED', 'CANCELLED', 'DECLINED'].includes(appointment.status);

  return (
    <>
      <article className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">
                {role === 'BLOOD_BANK' ? appointment.donor_name : appointment.blood_bank_name}
              </h3>
              <BloodGroupBadge bloodGroup={appointment.donor_blood_group} size="sm" />
              <StatusBadge status={appointment.status} label={appointment.status_label} />
              {appointment.checked_in_at && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  QR Checked In
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {role === 'BLOOD_BANK'
                ? `Blood Bank: ${appointment.blood_bank_name}`
                : `${appointment.blood_bank_city}`}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1 rounded-full">
            <Calendar className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
            {new Date(appointment.confirmed_datetime || appointment.proposed_datetime).toLocaleString('en-IN')}
          </span>
        </div>

        {appointment.slot_notes && (
          <p className="text-sm text-slate-600 bg-slate-50 border border-slate-100 rounded-xl p-3">
            <strong>Slot Notes:</strong> {appointment.slot_notes}
          </p>
        )}
        {appointment.outcome_notes && (
          <p className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
            <strong>Clinical Outcome Notes:</strong> {appointment.outcome_notes}
          </p>
        )}

        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Medical screening &amp; final eligibility determination are performed on site by licensed blood bank staff.
        </p>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
          {appointment.checkin_token && !['CANCELLED', 'DECLINED'].includes(appointment.status) && (
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 text-xs font-semibold hover:bg-slate-100"
            >
              <QrCode className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
              QR Check-In Pass
            </button>
          )}

          {!isFinal && (
            <>
              {appointment.status !== 'CONFIRMED' && onConfirm && (
                <button
                  type="button"
                  onClick={() => onConfirm(appointment)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Confirm Slot
                </button>
              )}
              {role === 'DONOR' && appointment.status === 'PROPOSED' && onDecline && (
                <button
                  type="button"
                  onClick={() => onDecline(appointment)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100"
                >
                  <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Decline Slot
                </button>
              )}
              {onReschedule && (
                <button
                  type="button"
                  onClick={() => onReschedule(appointment)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reschedule
                </button>
              )}
              {role === 'BLOOD_BANK' && onComplete && (
                <button
                  type="button"
                  onClick={() => onComplete(appointment)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                >
                  Record Screening &amp; Complete
                </button>
              )}
              {onCancel && (
                <button
                  type="button"
                  onClick={() => onCancel(appointment)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </button>
              )}
            </>
          )}
        </div>
      </article>

      <AppointmentQRModal
        isOpen={qrOpen}
        title="Appointment QR Check-In Pass"
        subtitle={`${appointment.blood_bank_name} — ${new Date(
          appointment.confirmed_datetime || appointment.proposed_datetime
        ).toLocaleString('en-IN')}`}
        checkinToken={appointment.checkin_token}
        checkedInAt={appointment.checked_in_at}
        onClose={() => setQrOpen(false)}
      />
    </>
  );
}
