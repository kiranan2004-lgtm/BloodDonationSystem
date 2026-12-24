import { Droplets } from 'lucide-react';

export default function BloodGroupBadge({ bloodGroup, size = 'md' }) {
  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-xs'
      : size === 'lg'
      ? 'px-3.5 py-1.5 text-base'
      : 'px-2.5 py-1 text-sm';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 font-bold text-red-800 ${sizeClass}`}
      aria-label={`Blood group ${bloodGroup}`}
    >
      <Droplets className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
      <span>{bloodGroup}</span>
    </span>
  );
}
