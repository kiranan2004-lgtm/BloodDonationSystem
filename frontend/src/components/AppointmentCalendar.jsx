import { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import StatusBadge from './StatusBadge';

export default function AppointmentCalendar({ appointments = [] }) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState(null);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const days = useMemo(() => {
    const firstWeekday = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= totalDays; d += 1) cells.push(d);
    return cells;
  }, [year, month]);

  const byDay = useMemo(() => {
    const map = {};
    appointments.forEach((appt) => {
      const dt = new Date(appt.confirmed_datetime || appt.proposed_datetime);
      if (dt.getFullYear() === year && dt.getMonth() === month) {
        const day = dt.getDate();
        if (!map[day]) map[day] = [];
        map[day].push(appt);
      }
    });
    return map;
  }, [appointments, year, month]);

  const monthLabel = cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const selectedList = selectedDay ? byDay[selectedDay] || [] : [];

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Calendar className="h-4 w-4 text-red-600" aria-hidden="true" />
          Appointment Calendar — {monthLabel}
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => {
              setSelectedDay(null);
              setCursor(new Date(year, month - 1, 1));
            }}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => {
              setSelectedDay(null);
              setCursor(new Date(year, month + 1, 1));
            }}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {days.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} className="h-14 rounded-xl bg-slate-50/50" />;
          const items = byDay[day] || [];
          const isSelected = selectedDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`h-14 rounded-xl border p-1.5 text-left flex flex-col justify-between transition-colors ${
                isSelected
                  ? 'border-red-600 bg-red-50'
                  : items.length > 0
                  ? 'border-red-200 bg-white hover:bg-red-50/40'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <span className="text-xs font-bold text-slate-800">{day}</span>
              {items.length > 0 && (
                <span className="inline-block rounded-full bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 self-end">
                  {items.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <p className="text-xs font-bold text-slate-700">
            Appointments on {selectedDay} {monthLabel}
          </p>
          {selectedList.length === 0 ? (
            <p className="text-xs text-slate-500">No appointments scheduled on this date.</p>
          ) : (
            selectedList.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">{a.blood_bank_name}</span> ({a.donor_name}) •{' '}
                  {new Date(a.confirmed_datetime || a.proposed_datetime).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
                <StatusBadge status={a.status} label={a.status_label} />
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
