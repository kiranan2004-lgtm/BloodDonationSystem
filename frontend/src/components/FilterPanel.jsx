export default function FilterPanel({ children, onSubmit, onReset, submitLabel = 'Apply Filters' }) {
  return (
    <div role="search">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
        className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-wrap gap-4 items-end"
      >
        {children}
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors"
          >
            {submitLabel}
          </button>
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-100 transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
