import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Building2, ClipboardList, Download, Flag, Play, ShieldAlert, UserCheck, Users } from 'lucide-react';
import api, { extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getCoordinatesForLocation } from '../utils/locations';
import Sidebar from '../components/Sidebar';
import StatusBadge from '../components/StatusBadge';
import BloodGroupBadge from '../components/BloodGroupBadge';
import AnalyticsCharts from '../components/AnalyticsCharts';
import IndiaActivityMap from '../components/IndiaActivityMap';
import ConfirmationModal from '../components/ConfirmationModal';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';

export default function AdminDashboard() {
  const { showToast } = useAuth();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState('analytics');
  const [dashboard, setDashboard] = useState(null);
  const [users, setUsers] = useState([]);
  const [donors, setDonors] = useState([]);
  const [bloodBanks, setBloodBanks] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [requests, setRequests] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [runningAuto, setRunningAuto] = useState(false);
  const [error, setError] = useState('');
  const [confirmState, setConfirmState] = useState(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, usersRes, donorsRes, banksRes, verifRes, reqRes, repRes] = await Promise.all([
        api.get('/admin/dashboard/'),
        api.get('/admin/users/'),
        api.get('/admin/donors/'),
        api.get('/admin/blood-banks/'),
        api.get('/admin/blood-banks/verifications/'),
        api.get('/admin/requests/'),
        api.get('/admin/reports/'),
      ]);
      setDashboard(dashRes.data);
      setUsers(usersRes.data.results || usersRes.data || []);
      setDonors(donorsRes.data.results || donorsRes.data || []);
      setBloodBanks(banksRes.data.results || banksRes.data || []);
      setVerifications(verifRes.data.results || verifRes.data || []);
      setRequests(reqRes.data.results || reqRes.data || []);
      setReports(repRes.data.results || repRes.data || []);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load administrator analytics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleRunAutomation = async () => {
    setRunningAuto(true);
    try {
      const res = await api.post('/admin/run-automation/');
      const s = res.data;
      showToast(
        `Maintenance complete: ${s.expired_requests} expired reqs, ${s.inventory_alerts_sent} stock alerts, ${s.appointment_reminders_sent} appt reminders, ${s.interval_reminders_sent} 90d reminders.`,
        'success'
      );
      await loadAdminData();
    } catch (err) {
      setError(extractApiError(err, 'Automation run failed.'));
    } finally {
      setRunningAuto(false);
    }
  };

  const handleExportCityCSV = () => {
    const rows = dashboard?.city_activity || [];
    const header = 'City,District,Requests,Fulfilled,Donors,BloodBanks,DonationCamps\n';
    const body = rows
      .map((r) => `"${r.city}","${r.district || 'Karnataka'}",${r.requests},${r.fulfilled},${r.donors},${r.blood_banks},${r.camps}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'lifelink-city-analytics.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleVerifyDonor = async (id, verification_status) => {
    try {
      await api.patch(`/admin/donors/${id}/verify/`, { verification_status });
      showToast(`Donor marked ${verification_status}.`, 'success');
      await loadAdminData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleVerifyBank = async (id, verification_status) => {
    try {
      await api.patch(`/admin/blood-banks/${id}/verify/`, { verification_status });
      showToast(`Blood bank marked ${verification_status}.`, 'success');
      await loadAdminData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleToggleDuplicate = async (req) => {
    try {
      await api.patch(`/admin/requests/${req.id}/flag-duplicate/`, {
        duplicate_flag: !req.duplicate_flag,
      });
      showToast('Duplicate flag updated.', 'info');
      await loadAdminData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleReportStatus = async (reportId, newStatus) => {
    try {
      await api.patch(`/admin/reports/${reportId}/`, {
        status: newStatus,
        resolution_notes: `Updated by admin to ${newStatus}`,
      });
      showToast(`Report ${newStatus.toLowerCase()}.`, 'success');
      await loadAdminData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const executeSuspendConfirm = async () => {
    if (!confirmState) return;
    const targetUser = confirmState.user;
    const suspendNext = !targetUser.is_suspended;
    setConfirmState(null);
    try {
      await api.patch(`/admin/users/${targetUser.id}/suspend/`, {
        is_suspended: suspendNext,
        suspension_reason: suspendNext ? 'Suspended during administrator review' : '',
      });
      showToast(suspendNext ? 'User suspended.' : 'User unsuspended.', 'info');
      await loadAdminData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const summary = dashboard?.summary || {};
  const mapMarkers = (dashboard?.city_activity || [])
    .map((c) => {
      const coords = getCoordinatesForLocation(null, c.district, c.city);
      if (!coords) return null;
      return {
        latitude: coords[0],
        longitude: coords[1],
        type: 'REQUEST',
        label: `${c.city}${c.district ? `, ${c.district}` : ''}`,
        subtitle: `${c.requests} requests • ${c.donors} donors • ${c.blood_banks} blood banks`,
      };
    })
    .filter(Boolean);

  const sidebarItems = [
    { id: 'analytics', label: 'City Analytics & Reports', icon: BarChart3 },
    { id: 'donors', label: 'Verify Donors', icon: UserCheck, badge: summary.pending_donors || 0 },
    { id: 'banks', label: 'Verify Blood Banks', icon: Building2, badge: summary.pending_blood_banks || 0 },
    { id: 'requests', label: 'Requests & Duplicates', icon: ClipboardList, badge: summary.duplicate_flagged_requests || 0 },
    { id: 'users', label: 'Users & Moderation', icon: Users },
    { id: 'reports', label: 'Abuse & Comm Reports', icon: Flag, badge: summary.open_reports || 0 },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col lg:flex-row gap-6">
      <Sidebar items={sidebarItems} activeTab={activeTab} onSelectTab={setActiveTab} roleLabel="Administrator Console" />

      <div className="flex-1 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="h-6 w-6 text-red-600" aria-hidden="true" />
              {t('adminDashboardTitle')}
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Verify blood banks and donors, run automated expiry/reminders, and monitor city-wise reporting.
            </p>
          </div>
          <button
            type="button"
            disabled={runningAuto}
            onClick={handleRunAutomation}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {runningAuto ? 'Running Jobs...' : 'Run Expiry & Reminders'}
          </button>
        </div>

        <ErrorMessage message={error} onRetry={loadAdminData} />

        {loading ? (
          <LoadingSpinner skeleton label="Loading administrator metrics..." />
        ) : (
          <>
            {activeTab === 'analytics' && dashboard && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    { label: 'Total Users', value: summary.total_users },
                    { label: 'Verified Donors', value: summary.verified_donors },
                    { label: 'Verified Blood Banks', value: summary.verified_blood_banks },
                    { label: 'Active Requests', value: summary.active_requests },
                    { label: 'Upcoming Camps', value: summary.upcoming_camps },
                    { label: 'Open Reports', value: summary.open_reports },
                  ].map((card) => (
                    <div key={card.label} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                      <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                      <p className="mt-1 text-2xl font-extrabold text-slate-900">{card.value ?? 0}</p>
                    </div>
                  ))}
                </div>

                <AnalyticsCharts cityActivity={dashboard.city_activity} bloodGroupStats={dashboard.requests_by_blood_group} />

                {/* City-Wise Reporting Table + CSV Export */}
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900">City-Wise Analytics &amp; Reporting</h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Print / PDF Report
                      </button>
                      <button
                        type="button"
                        onClick={handleExportCityCSV}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Export CSV
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 uppercase text-slate-600 border-b border-slate-200">
                        <tr>
                          <th scope="col" className="px-4 py-3">City</th>
                          <th scope="col" className="px-4 py-3">District (Karnataka)</th>
                          <th scope="col" className="px-4 py-3">Requests</th>
                          <th scope="col" className="px-4 py-3">Fulfilled</th>
                          <th scope="col" className="px-4 py-3">Donors</th>
                          <th scope="col" className="px-4 py-3">Blood Banks</th>
                          <th scope="col" className="px-4 py-3">Camps</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(dashboard.city_activity || []).map((c) => (
                          <tr key={c.city}>
                            <td className="px-4 py-2.5 font-bold text-slate-900">{c.city}</td>
                            <td className="px-4 py-2.5 text-slate-600">{c.district || 'Karnataka'}</td>
                            <td className="px-4 py-2.5 font-semibold text-red-700">{c.requests}</td>
                            <td className="px-4 py-2.5 font-semibold text-emerald-700">{c.fulfilled}</td>
                            <td className="px-4 py-2.5 text-slate-700">{c.donors}</td>
                            <td className="px-4 py-2.5 text-slate-700">{c.blood_banks}</td>
                            <td className="px-4 py-2.5 text-slate-700">{c.camps}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <IndiaActivityMap markers={mapMarkers} title="City-Wise Platform Activity" />

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                    <h2 className="text-sm font-bold text-slate-900">Recent Administrator Audit Log</h2>
                  </div>
                  {dashboard.recent_audit_logs?.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500 text-center">No audit actions recorded yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 uppercase text-slate-600 border-b border-slate-200">
                          <tr>
                            <th scope="col" className="px-4 py-3">Timestamp</th>
                            <th scope="col" className="px-4 py-3">Actor</th>
                            <th scope="col" className="px-4 py-3">Action</th>
                            <th scope="col" className="px-4 py-3">Target</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dashboard.recent_audit_logs.map((log) => (
                            <tr key={log.id}>
                              <td className="px-4 py-2.5 text-slate-500">{new Date(log.created_at).toLocaleString('en-IN')}</td>
                              <td className="px-4 py-2.5 font-medium text-slate-800">{log.actor_email}</td>
                              <td className="px-4 py-2.5 font-semibold text-red-700">{log.action}</td>
                              <td className="px-4 py-2.5 text-slate-600">{log.target_type}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'donors' && (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                  <h2 className="text-sm font-bold text-slate-900">Donor Verification Queue</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                      <tr>
                        <th scope="col" className="px-4 py-3">Donor</th>
                        <th scope="col" className="px-4 py-3">Group</th>
                        <th scope="col" className="px-4 py-3">City</th>
                        <th scope="col" className="px-4 py-3">Status</th>
                        <th scope="col" className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {donors.map((d) => (
                        <tr key={d.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{d.full_name}</p>
                            <p className="text-xs text-slate-500">{d.email}</p>
                          </td>
                          <td className="px-4 py-3"><BloodGroupBadge bloodGroup={d.blood_group} size="sm" /></td>
                          <td className="px-4 py-3 text-slate-700">{d.city}, {d.state}</td>
                          <td className="px-4 py-3"><StatusBadge status={d.verification_status} /></td>
                          <td className="px-4 py-3">
                            <div className="flex gap-2">
                              <button type="button" onClick={() => handleVerifyDonor(d.id, 'VERIFIED')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">Verify</button>
                              <button type="button" onClick={() => handleVerifyDonor(d.id, 'REJECTED')} className="px-2.5 py-1 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50">Reject</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'banks' && (
              <div className="space-y-6">
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                    <h2 className="text-sm font-bold text-slate-900">Blood Bank Approval Queue</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                        <tr>
                          <th scope="col" className="px-4 py-3">Blood Bank</th>
                          <th scope="col" className="px-4 py-3">Reg. No.</th>
                          <th scope="col" className="px-4 py-3">Location</th>
                          <th scope="col" className="px-4 py-3">Status</th>
                          <th scope="col" className="px-4 py-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {bloodBanks.map((b) => (
                          <tr key={b.id}>
                            <td className="px-4 py-3 font-semibold text-slate-900">{b.name}</td>
                            <td className="px-4 py-3 text-slate-600">{b.registration_number}</td>
                            <td className="px-4 py-3 text-slate-700">{b.city}, {b.state}</td>
                            <td className="px-4 py-3"><StatusBadge status={b.verification_status} /></td>
                            <td className="px-4 py-3">
                              <div className="flex gap-2">
                                <button type="button" onClick={() => handleVerifyBank(b.id, 'VERIFIED')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">Approve</button>
                                <button type="button" onClick={() => handleVerifyBank(b.id, 'REJECTED')} className="px-2.5 py-1 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50">Reject</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                    <h2 className="text-sm font-bold text-slate-900">Submitted Verification Documents ({verifications.length})</h2>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {verifications.map((v) => (
                      <div key={v.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-bold text-slate-900">{v.blood_bank_name} — {v.document_type}</p>
                          <p className="text-slate-500">Ref: {v.registration_reference} {v.notes ? `• ${v.notes}` : ''}</p>
                        </div>
                        <StatusBadge status={v.status} label={v.status_label} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'requests' && (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                  <h2 className="text-sm font-bold text-slate-900">All Blood Requests &amp; Duplicate Review</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                      <tr>
                        <th scope="col" className="px-4 py-3">Hospital &amp; City</th>
                        <th scope="col" className="px-4 py-3">Group</th>
                        <th scope="col" className="px-4 py-3">Status</th>
                        <th scope="col" className="px-4 py-3">Duplicate</th>
                        <th scope="col" className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {requests.map((r) => (
                        <tr key={r.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{r.hospital_name}</p>
                            <p className="text-xs text-slate-500">{r.city}, {r.state} • {r.required_date}</p>
                          </td>
                          <td className="px-4 py-3"><BloodGroupBadge bloodGroup={r.blood_group} size="sm" /></td>
                          <td className="px-4 py-3"><StatusBadge status={r.status} label={r.status_label} /></td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            {r.duplicate_flag ? <span className="text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">Flagged</span> : <span className="text-slate-500">Clean</span>}
                          </td>
                          <td className="px-4 py-3">
                            <button type="button" onClick={() => handleToggleDuplicate(r)} className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                              {r.duplicate_flag ? 'Clear Flag' : 'Flag Duplicate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'users' && (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                  <h2 className="text-sm font-bold text-slate-900">Registered Platform Users</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                      <tr>
                        <th scope="col" className="px-4 py-3">User</th>
                        <th scope="col" className="px-4 py-3">Role</th>
                        <th scope="col" className="px-4 py-3">City</th>
                        <th scope="col" className="px-4 py-3">Account State</th>
                        <th scope="col" className="px-4 py-3">Moderation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{u.full_name}</p>
                            <p className="text-xs text-slate-500">{u.email}</p>
                          </td>
                          <td className="px-4 py-3 text-xs font-bold text-slate-700">{u.role}</td>
                          <td className="px-4 py-3 text-slate-600">{u.city || '—'}</td>
                          <td className="px-4 py-3">
                            <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${u.is_suspended ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}>
                              {u.is_suspended ? 'Suspended' : 'Active'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {u.role !== 'ADMIN' && (
                              <button
                                type="button"
                                onClick={() => setConfirmState({ user: u })}
                                className={`px-3 py-1 rounded-lg text-xs font-semibold ${u.is_suspended ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'border border-red-300 text-red-700 hover:bg-red-50'}`}
                              >
                                {u.is_suspended ? 'Unsuspend' : 'Suspend'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'reports' && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Reported Incidents &amp; Communication Abuse</h2>
                {reports.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">No abuse reports filed.</div>
                ) : (
                  reports.map((rep) => (
                    <div key={rep.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-bold text-slate-900">{rep.reason}</span>
                          <p className="text-xs text-slate-500">Reported by {rep.reporter_email}</p>
                        </div>
                        <StatusBadge status={rep.status} />
                      </div>
                      <p className="text-sm text-slate-700">{rep.details}</p>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => handleReportStatus(rep.id, 'RESOLVED')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">Mark Resolved</button>
                        <button type="button" onClick={() => handleReportStatus(rep.id, 'DISMISSED')} className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100">Dismiss</button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmationModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.user?.is_suspended ? 'Restore User Account?' : 'Suspend User Account?'}
        message={
          confirmState?.user?.is_suspended
            ? `Allow ${confirmState?.user?.full_name} to sign in and use LifeLink again?`
            : `Suspending ${confirmState?.user?.full_name} immediately blocks login and matching participation.`
        }
        confirmLabel={confirmState?.user?.is_suspended ? 'Unsuspend Account' : 'Suspend Account'}
        variant={confirmState?.user?.is_suspended ? 'success' : 'danger'}
        onConfirm={executeSuspendConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
