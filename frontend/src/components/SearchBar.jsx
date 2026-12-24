import { Search } from 'lucide-react';

export default function SearchBar({ value, onChange, placeholder = 'Search...', label = 'Search', inputRef }) {
  return (
    <div className="relative flex-1">
      <label className="visually-hidden">{label}</label>
      <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-600"
      />
    </div>
  );
}
