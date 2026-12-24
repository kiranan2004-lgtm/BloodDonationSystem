import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Sidebar({ items, activeTab, onSelectTab, roleLabel }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      aria-label="Dashboard navigation"
      className={`w-full shrink-0 transition-all duration-200 ${collapsed ? 'lg:w-20' : 'lg:w-64'}`}
    >
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2 px-2 py-1">
          {!collapsed && (
            <p className="text-xs font-bold uppercase tracking-wider text-red-700 truncate">
              {roleLabel}
            </p>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex items-center justify-center h-7 w-7 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav aria-label="Dashboard sections" className="mt-2 flex lg:flex-col gap-1.5 overflow-x-auto">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                title={collapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`ml-auto rounded-full px-2 py-0.5 text-xs font-bold ${
                      isActive ? 'bg-white text-red-800' : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
