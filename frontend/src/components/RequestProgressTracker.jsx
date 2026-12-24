import { CheckCircle2, Circle, XCircle } from 'lucide-react';

const STEPS = [
  { key: 'PENDING', label: 'Request Posted' },
  { key: 'SEARCHING', label: 'Donor Discovery' },
  { key: 'COORDINATION', label: 'Responses / Blood Bank' },
  { key: 'FULFILLED', label: 'Fulfilled' },
];

export default function RequestProgressTracker({ status }) {
  const isTerminalClosed = status === 'CANCELLED' || status === 'EXPIRED';

  const activeIdx =
    status === 'FULFILLED'
      ? 3
      : status === 'RESPONSES_RECEIVED' || status === 'BLOOD_BANK_CONTACTED'
      ? 2
      : status === 'SEARCHING' || status === 'MATCHING'
      ? 1
      : 0;

  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3" aria-label="Request progress">
      <div className="flex items-center justify-between gap-2 overflow-x-auto">
        {STEPS.map((step, idx) => {
          const completed = !isTerminalClosed && idx <= activeIdx;
          const isLast = idx === STEPS.length - 1;
          return (
            <div key={step.key} className="flex items-center gap-2 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 shrink-0">
                {isTerminalClosed && idx === activeIdx ? (
                  <XCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />
                ) : completed ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-300" aria-hidden="true" />
                )}
                <span
                  className={`text-[11px] font-semibold whitespace-nowrap ${
                    completed ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {!isLast && (
                <div
                  className={`h-0.5 flex-1 min-w-[16px] ${
                    !isTerminalClosed && idx < activeIdx ? 'bg-emerald-500' : 'bg-slate-200'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
      {isTerminalClosed && (
        <p className="mt-1.5 text-[11px] font-semibold text-rose-700">
          Status: {status === 'CANCELLED' ? 'Cancelled by requester' : 'Expired automatically'}
        </p>
      )}
    </div>
  );
}
