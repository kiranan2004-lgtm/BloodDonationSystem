import { AlertCircle, CheckCircle2, Clock, Mail, ShieldCheck, XCircle } from 'lucide-react';

const STATUS_STYLES = {
  PENDING: { cls: 'bg-slate-100 text-slate-800 border-slate-300', icon: Clock, label: 'Pending' },
  SEARCHING: { cls: 'bg-amber-50 text-amber-800 border-amber-300', icon: Clock, label: 'Searching' },
  MATCHING: { cls: 'bg-amber-50 text-amber-800 border-amber-300', icon: Clock, label: 'Searching' },
  RESPONSES_RECEIVED: {
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    icon: CheckCircle2,
    label: 'Responses Received',
  },
  BLOOD_BANK_CONTACTED: {
    cls: 'bg-blue-50 text-blue-800 border-blue-200',
    icon: Mail,
    label: 'Blood Bank Contacted',
  },
  FULFILLED: { cls: 'bg-emerald-100 text-emerald-900 border-emerald-300', icon: ShieldCheck, label: 'Fulfilled' },
  CANCELLED: { cls: 'bg-slate-100 text-slate-600 border-slate-300', icon: XCircle, label: 'Cancelled' },
  EXPIRED: { cls: 'bg-rose-50 text-rose-800 border-rose-200', icon: AlertCircle, label: 'Expired' },
  VERIFIED: { cls: 'bg-emerald-50 text-emerald-800 border-emerald-300', icon: ShieldCheck, label: 'Verified' },
  REJECTED: { cls: 'bg-rose-50 text-rose-800 border-rose-300', icon: XCircle, label: 'Rejected' },
  ACCEPTED: { cls: 'bg-emerald-50 text-emerald-800 border-emerald-300', icon: CheckCircle2, label: 'Accepted' },
  DECLINED: { cls: 'bg-slate-100 text-slate-700 border-slate-300', icon: XCircle, label: 'Declined' },
  NOTIFIED: { cls: 'bg-amber-50 text-amber-800 border-amber-300', icon: Clock, label: 'Notified' },
  INVITATION_SENT: { cls: 'bg-amber-50 text-amber-800 border-amber-300', icon: Mail, label: 'Invitation Sent' },
  PROPOSED: { cls: 'bg-amber-50 text-amber-800 border-amber-300', icon: Clock, label: 'Proposed' },
  CONFIRMED: { cls: 'bg-emerald-50 text-emerald-800 border-emerald-300', icon: CheckCircle2, label: 'Confirmed' },
  RESCHEDULED: { cls: 'bg-amber-100 text-amber-900 border-amber-300', icon: Clock, label: 'Rescheduled' },
  COMPLETED: { cls: 'bg-emerald-100 text-emerald-900 border-emerald-300', icon: ShieldCheck, label: 'Completed' },
  OPEN: { cls: 'bg-red-50 text-red-800 border-red-300', icon: AlertCircle, label: 'Open' },
  UNDER_REVIEW: { cls: 'bg-amber-50 text-amber-800 border-amber-300', icon: Clock, label: 'Under Review' },
  RESOLVED: { cls: 'bg-emerald-50 text-emerald-800 border-emerald-300', icon: CheckCircle2, label: 'Resolved' },
  DISMISSED: { cls: 'bg-slate-100 text-slate-700 border-slate-300', icon: XCircle, label: 'Dismissed' },
  CRITICAL: { cls: 'bg-red-100 text-red-900 border-red-300', icon: AlertCircle, label: 'Critical' },
  HIGH: { cls: 'bg-orange-50 text-orange-800 border-orange-300', icon: AlertCircle, label: 'High' },
  MODERATE: { cls: 'bg-amber-50 text-amber-800 border-amber-300', icon: Clock, label: 'Moderate' },
  LOW: { cls: 'bg-slate-100 text-slate-700 border-slate-300', icon: Clock, label: 'Low' },
};

export default function StatusBadge({ status, label }) {
  const cfg = STATUS_STYLES[status] || {
    cls: 'bg-slate-100 text-slate-800 border-slate-300',
    icon: Clock,
    label: status || 'Unknown',
  };
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label || cfg.label}</span>
    </span>
  );
}
