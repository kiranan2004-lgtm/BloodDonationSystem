import { Building2, Calendar, MapPin, MessageSquare, Phone, Users } from 'lucide-react';
import BloodGroupBadge from './BloodGroupBadge';
import StatusBadge from './StatusBadge';
import RequestProgressTracker from './RequestProgressTracker';

export default function RequestCard({
  request,
  role = 'REQUESTER',
  onEdit,
  onCancel,
  onResolve,
  onAccept,
  onDecline,
  onReport,
  onOpenChat,
}) {
  const isActive = ['PENDING', 'SEARCHING', 'MATCHING', 'RESPONSES_RECEIVED', 'BLOOD_BANK_CONTACTED'].includes(
    request.status
  );

  return (
    <article className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:border-slate-300 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <BloodGroupBadge bloodGroup={request.blood_group} />
          <StatusBadge status={request.status} label={request.status_label} />
          <StatusBadge status={request.urgency} label={`${request.urgency_label || request.urgency} Urgency`} />
          {request.duplicate_flag && (
            <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              Flagged Potential Duplicate
            </span>
          )}
        </div>
        <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
          {request.units_required} Unit{request.units_required > 1 ? 's' : ''} Needed
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-700">
        <div className="flex items-start gap-2">
          <Building2 className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-slate-900">{request.hospital_name}</p>
            {request.hospital_address && (
              <p className="text-xs text-slate-500 mt-0.5">{request.hospital_address}</p>
            )}
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              Hospital Desk: {request.hospital_contact}
            </p>
          </div>
        </div>

        <div className="space-y-1">
          <p className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span>
              {request.locality ? `${request.locality}, ` : ''}
              {request.city}, {request.district}
            </span>
          </p>
          <p className="flex items-center gap-1.5 text-xs text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            <span>Required by: {request.required_date}</span>
          </p>
        </div>
      </div>

      {request.description && (
        <p className="mt-3 text-sm text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100">
          {request.description}
        </p>
      )}

      {role === 'REQUESTER' && (
        <div className="mt-3">
          <RequestProgressTracker status={request.status} />
        </div>
      )}

      <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Notified: <strong className="text-slate-900">{request.notified_count ?? 0}</strong>
          </span>
          <span>
            Accepted: <strong className="text-emerald-700">{request.accepted_count ?? 0}</strong>
          </span>
          <span>
            Declined: <strong className="text-slate-700">{request.declined_count ?? 0}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role === 'REQUESTER' && isActive && (
            <>
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(request)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100"
                >
                  Edit
                </button>
              )}
              {onResolve && (
                <button
                  type="button"
                  onClick={() => onResolve(request)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  Mark Fulfilled
                </button>
              )}
              {onCancel && (
                <button
                  type="button"
                  onClick={() => onCancel(request)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50"
                >
                  Cancel Request
                </button>
              )}
            </>
          )}

          {role === 'DONOR' && isActive && (
            <>
              {request.my_response_status === 'ACCEPTED' || request.my_response_status === 'DECLINED' ? (
                <StatusBadge status={request.my_response_status} label={`You ${request.my_response_status}`} />
              ) : (
                <>
                  {onAccept && (
                    <button
                      type="button"
                      onClick={() => onAccept(request)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                    >
                      Accept Request
                    </button>
                  )}
                  {onDecline && (
                    <button
                      type="button"
                      onClick={() => onDecline(request)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100"
                    >
                      Decline
                    </button>
                  )}
                </>
              )}
              {onReport && (
                <button
                  type="button"
                  onClick={() => onReport(request)}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-red-700 hover:bg-red-50"
                >
                  Report
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {role === 'REQUESTER' &&
        Array.isArray(request.blood_bank_conversations) &&
        request.blood_bank_conversations.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Blood Bank Responses
            </p>
            <div className="flex flex-wrap gap-2">
              {request.blood_bank_conversations.map((c) => (
                <button
                  key={c.conversation_id}
                  type="button"
                  onClick={() => onOpenChat?.(c.conversation_id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  Chat with {c.blood_bank_name}
                </button>
              ))}
            </div>
          </div>
        )}

      {role === 'REQUESTER' && Array.isArray(request.responses) && request.responses.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Donor Responses (Consent-Gated)
          </p>
          {request.responses.map((resp) => (
            <div
              key={resp.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
            >
              <div>
                <span className="font-semibold text-slate-900">{resp.donor_name}</span>{' '}
                <span className="text-slate-500">({resp.donor_city})</span>
                {resp.message && <p className="text-slate-600 mt-0.5">“{resp.message}”</p>}
                {resp.shared_contact && (
                  <p className="text-emerald-800 font-semibold mt-0.5">
                    Shared Contact ({resp.shared_contact.method}): {resp.shared_contact.value}
                  </p>
                )}
              </div>
              <StatusBadge status={resp.status} />
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
