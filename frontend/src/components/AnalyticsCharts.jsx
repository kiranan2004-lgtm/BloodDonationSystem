import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const PIE_COLORS = ['#DC2626', '#991B1B', '#EF4444', '#F59E0B', '#16A34A', '#475569', '#64748B', '#0F172A'];

export default function AnalyticsCharts({ cityActivity = [], bloodGroupStats = [] }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 mb-4">City-Wise Requests &amp; Donors</h2>
        <div className="h-64">
          {cityActivity.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cityActivity} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="city" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="requests" name="Blood Requests" fill="#DC2626" radius={[6, 6, 0, 0]} />
                <Bar dataKey="donors" name="Registered Donors" fill="#64748B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-slate-500 py-16 text-center">No city activity recorded yet.</p>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 mb-4">Requests by Blood Group</h2>
        <div className="h-64">
          {bloodGroupStats.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={bloodGroupStats}
                  dataKey="count"
                  nameKey="blood_group"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={88}
                  paddingAngle={2}
                >
                  {bloodGroupStats.map((entry, idx) => (
                    <Cell key={entry.blood_group} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-slate-500 py-16 text-center">No blood request data yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
