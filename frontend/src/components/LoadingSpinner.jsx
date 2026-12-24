export default function LoadingSpinner({ label = 'Loading data...', skeleton = false }) {
  if (skeleton) {
    return (
      <div className="space-y-3" role="status" aria-label={label}>
        <div className="h-24 rounded-xl bg-slate-200 animate-pulse" />
        <div className="h-24 rounded-xl bg-slate-200 animate-pulse" />
        <span className="visually-hidden">{label}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center py-10 gap-3" role="status">
      <div className="h-9 w-9 rounded-full border-4 border-red-200 border-t-red-700 animate-spin" />
      <p className="text-sm font-medium text-slate-600">{label}</p>
    </div>
  );
}
