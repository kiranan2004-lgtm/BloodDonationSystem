import { useEffect, useId, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, QrCode, X } from 'lucide-react';

export default function AppointmentQRModal({ isOpen, title, subtitle, checkinToken, checkedInAt, onClose }) {
  const dialogRef = useRef(null);
  const headingId = useId();

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (isOpen && !d.open) d.showModal();
    else if (!isOpen && d.open) d.close();
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="bg-white text-slate-900"
    >
      <div className="p-6 text-center space-y-4">
        <div className="flex items-start justify-between gap-2 text-left">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-red-600" aria-hidden="true" />
            <h1 id={headingId} className="text-lg font-bold text-slate-900">
              {title || 'Appointment QR Check-In Pass'}
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR pass"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {subtitle && <p className="text-xs text-slate-600">{subtitle}</p>}

        {checkinToken && (
          <div className="inline-flex flex-col items-center p-4 rounded-2xl border border-slate-200 bg-slate-50">
            <QRCodeSVG value={String(checkinToken)} size={184} includeMargin />
            <p className="mt-3 text-[11px] font-mono text-slate-600 break-all max-w-[240px]">
              Token: {checkinToken}
            </p>
          </div>
        )}

        {checkedInAt ? (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Checked in at {new Date(checkedInAt).toLocaleString('en-IN')}
          </div>
        ) : (
          <p className="text-xs text-slate-500 leading-relaxed">
            Present this QR pass at the licensed blood bank reception desk. Staff will verify arrival and initiate clinical screening.
          </p>
        )}

        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="w-full min-h-[42px] rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
        >
          Done
        </button>
      </div>
    </dialog>
  );
}
