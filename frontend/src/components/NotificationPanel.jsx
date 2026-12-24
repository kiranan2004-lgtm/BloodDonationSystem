import { useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function NotificationPanel({ compact = false }) {
  const { notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useAuth();
  const [filterMode, setFilterMode] = useState('ALL');

  const filtered = filterMode === 'UNREAD' ? notifications.filter((n) => !n.is_read) : notifications;
  const visibleItems = compact ? filtered.slice(0, 6) : filtered;

  return (
    <section
      aria-label="In-app notifications"
      className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-red-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">
            Notification Centre {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {!compact && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilterMode('ALL')}
                className={`px-2.5 py-1 rounded-md ${
                  filterMode === 'ALL' ? 'bg-red-600 text-white' : 'text-slate-600'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('UNREAD')}
                className={`px-2.5 py-1 rounded-md ${
                  filterMode === 'UNREAD' ? 'bg-red-600 text-white' : 'text-slate-600'
                }`}
              >
                Unread
              </button>
            </div>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:text-red-800 px-2.5 py-1.5 rounded-lg hover:bg-red-50"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {visibleItems.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500">
          {filterMode === 'UNREAD'
            ? 'No unread notifications.'
            : 'No notifications yet. Matching alerts, reminders, and appointment updates appear here.'}
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {visibleItems.map((item) => (
            <li
              key={item.id}
              className={`px-5 py-4 transition-colors ${item.is_read ? 'bg-white' : 'bg-red-50/40'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {item.notification_type?.replaceAll('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600 leading-relaxed">{item.message}</p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {new Date(item.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
                {!item.is_read && (
                  <button
                    type="button"
                    onClick={() => markNotificationRead(item.id)}
                    aria-label={`Mark "${item.title}" as read`}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Read
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
