import { FormEvent, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { useAdmin } from '../auth';
import { ApiError, apiJson } from '../lib/api';
import { supabase } from '../lib/supabase';

type Health = {
  scope: { type: string; organizationId: string | null };
  window: { start: string; end: string; minutes: number };
  availability: { process: string; database: string };
  serviceRoleConfigured: boolean;
  telemetry: 'available' | 'empty' | 'memory';
  measured: boolean;
  requests: {
    total: number;
    successful: number;
    failed: number;
    clientErrors: number;
    perMinute: number;
  };
  latency: { averageMs: number | null; p95Ms: number | null };
  errorRatePercent: number | null;
  healthStatus: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  categories: { category: string; requests: number; failed: number }[];
  series: { t: string; requests: number; failed: number; p95Ms: number | null }[];
  organizations: {
    id: string;
    name: string;
    status: string;
    requests: number;
    perMinute: number;
    successful: number;
    failed: number;
    errorRatePercent: number | null;
    averageMs: number | null;
    p95Ms: number | null;
    healthStatus: string;
    measured: boolean;
  }[];
  unattributedRequests: number;
  incidents: {
    id: string;
    severity: string;
    scope: string;
    status: string;
    since: string;
    summary: string;
  }[];
  lastUpdated: string;
  alerting: string;
};

const WINDOWS = [
  [15, '15 min'],
  [60, '1 hour'],
  [360, '6 hours'],
  [1440, '24 hours'],
] as const;

function tone(status: string) {
  if (status === 'healthy') return 'bg-emerald-50 text-emerald-800';
  if (status === 'degraded') return 'bg-amber-50 text-amber-900';
  if (status === 'unhealthy') return 'bg-red-50 text-red-800';
  return 'bg-slate-100 text-slate-600';
}

function label(status: string) {
  if (status === 'healthy') return 'Healthy';
  if (status === 'degraded') return 'Degraded';
  if (status === 'unhealthy') return 'Unhealthy';
  return 'Unknown';
}

export function SystemHealthPage() {
  const admin = useAdmin();
  const platform = Boolean(admin?.devOpen || admin?.role === 'admin');
  const [minutes, setMinutes] = useState(60);
  const [auto, setAuto] = useState(true);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [updated, setUpdated] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [tick, setTick] = useState(0);
  const { orgId } = useParams();

  useEffect(() => {
    const controller = new AbortController();
    let timer = 0;
    let inFlight = false;
    async function load() {
      if (document.visibilityState === 'hidden') return;
      if (inFlight) return;
      inFlight = true;
      setLoading(true);
      try {
        const scope = orgId ? `&org=${orgId}` : '';
        const data = await apiJson<Health>(`/api/system/health?minutes=${minutes}${scope}`, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setHealth(data);
          setError(null);
          setUpdated(new Date().toISOString());
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'System health data is temporarily unavailable.',
        );
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    if (auto) timer = window.setInterval(() => void load(), 45000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [minutes, auto, tick, orgId]);

  const rows = (health?.organizations ?? []).filter((row) => {
    const matchesName = row.name.toLowerCase().includes(query.trim().toLowerCase());
    const matchesStatus = statusFilter === 'all' || row.healthStatus === statusFilter;
    return matchesName && matchesStatus;
  });
  const chart = (health?.series ?? []).map((point) => ({
    ...point,
    time: new Date(point.t).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }),
  }));

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">System Health</h1>
          <p className="mt-1 text-sm text-slate-500">
            {platform
              ? 'Traffic this API process actually handled. A quiet organization is not marked unhealthy.'
              : 'Traffic tied to your organization by the server. Other organizations are not included.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="inp w-auto"
            value={minutes}
            onChange={(event) => setMinutes(Number(event.target.value))}
          >
            {WINDOWS.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
          <button type="button" className="btn" onClick={() => setAuto((value) => !value)}>
            {auto ? 'Pause refresh' : 'Resume refresh'}
          </button>
          <button type="button" className="btn" onClick={() => setTick((value) => value + 1)}>
            Refresh
          </button>
        </div>
      </header>
      <p className="mb-4 text-xs text-slate-500">
        {updated
          ? `Last successful update ${new Date(updated).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}.`
          : 'No successful update yet.'}
        {health ? ` Window ${health.window.minutes} minutes. Telemetry: ${health.telemetry}.` : ''}
        {auto ? ' Refreshes every 45 seconds.' : ' Automatic refresh is paused.'}
      </p>
      {error ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          System health data is temporarily unavailable.
          {updated
            ? ` Last successful update: ${new Date(updated).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}.`
            : ''}{' '}
          {error}
        </p>
      ) : null}
      {health && !health.serviceRoleConfigured ? (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          The API is not using a service-role key, so some checks may be incomplete.
        </p>
      ) : null}
      {loading && !health ? <p className="text-sm text-slate-500">Loading measurements…</p> : null}
      {health ? (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <span className={`rounded-full px-3 py-1 text-sm ${tone(health.healthStatus)}`}>
              {label(health.healthStatus)}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-sm ${health.availability.database === 'up' ? tone('healthy') : tone('unhealthy')}`}
            >
              Database {health.availability.database}
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-600">
              Process {health.availability.process}
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card
              label="Requests"
              value={health.measured ? String(health.requests.total) : '—'}
              note={health.measured ? `${health.requests.perMinute} / min` : 'No samples'}
            />
            <Card
              label="Server error rate"
              value={health.errorRatePercent == null ? '—' : `${health.errorRatePercent}%`}
              note="5xx divided by all requests"
            />
            <Card
              label="Average latency"
              value={health.latency.averageMs == null ? '—' : `${health.latency.averageMs} ms`}
              note="Observed by this API"
            />
            <Card
              label="p95 latency"
              value={health.latency.p95Ms == null ? '—' : `${health.latency.p95Ms} ms`}
              note="Histogram, not an exact percentile"
            />
          </div>
          <div className="card mt-6 p-4">
            <h2 className="mb-3 font-medium">Requests over time</h2>
            {chart.length ? (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chart}>
                    <CartesianGrid stroke="#e2e8f0" />
                    <XAxis dataKey="time" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="requests"
                      name="Requests"
                      stroke="#0f766e"
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="failed"
                      name="Server errors"
                      stroke="#b91c1c"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                No requests were recorded in this window. That is unknown, not healthy.
              </p>
            )}
          </div>
          <div className="card mt-6 overflow-x-auto">
            <h2 className="px-4 pt-4 font-medium">Traffic by API category</h2>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th>Requests</th>
                  <th>Server errors</th>
                </tr>
              </thead>
              <tbody>
                {health.categories.map((row) => (
                  <tr key={row.category} className="border-t border-slate-100">
                    <td className="px-4 py-3">{row.category}</td>
                    <td>{row.requests}</td>
                    <td>{row.failed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!health.categories.length ? (
              <p className="p-4 text-sm text-slate-500">No category totals yet.</p>
            ) : null}
          </div>
          {platform ? (
            <div className="card mt-6 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
                <h2 className="font-medium">Organization traffic</h2>
                <div className="flex gap-2">
                  <input
                    className="inp w-auto"
                    placeholder="Search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  <select
                    className="inp w-auto"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                  >
                    <option value="all">All statuses</option>
                    <option value="healthy">Healthy</option>
                    <option value="degraded">Degraded</option>
                    <option value="unhealthy">Unhealthy</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </div>
              </div>
              <p className="px-4 pt-2 text-xs text-slate-500">
                Requests not tied to a verified organization: {health.unattributedRequests}. These
                are not assigned to a campus.
              </p>
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Organization</th>
                    <th>Status</th>
                    <th>Requests</th>
                    <th>/ min</th>
                    <th>Errors</th>
                    <th>Error rate</th>
                    <th>Avg</th>
                    <th>p95</th>
                    <th>Health</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-medium">
                        <Link to={`/org/${row.id}/health`}>{row.name}</Link>
                      </td>
                      <td>{row.status}</td>
                      <td>{row.measured ? row.requests : '—'}</td>
                      <td>{row.measured ? row.perMinute : '—'}</td>
                      <td>{row.measured ? row.failed : '—'}</td>
                      <td>{row.errorRatePercent == null ? '—' : `${row.errorRatePercent}%`}</td>
                      <td>{row.averageMs == null ? '—' : `${row.averageMs} ms`}</td>
                      <td>{row.p95Ms == null ? '—' : `${row.p95Ms} ms`}</td>
                      <td>
                        <span
                          className={`rounded-full px-2 py-1 text-xs ${tone(row.healthStatus)}`}
                        >
                          {label(row.healthStatus)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rows.length ? (
                <p className="p-4 text-sm text-slate-500">No organizations match.</p>
              ) : null}
            </div>
          ) : null}
          <div className="card mt-6 p-4">
            <h2 className="font-medium">Incidents</h2>
            <p className="mt-1 text-xs text-slate-500">
              Calculated from this window. Email and SMS alerts are not enabled.
            </p>
            {health.incidents.length ? (
              <ul className="mt-3 space-y-2 text-sm">
                {health.incidents.map((incident) => (
                  <li key={incident.id} className="rounded-lg border border-slate-200 px-3 py-2">
                    <span className="font-medium">{incident.severity}</span> · {incident.scope} ·{' '}
                    {incident.status}
                    <p>{incident.summary}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-500">No incident is open for this window.</p>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Card({ label: name, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-slate-500">{name}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </div>
  );
}

export function SecurityPage() {
  const admin = useAdmin();
  const [expires, setExpires] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const at = data.session?.expires_at;
      setExpires(
        at ? new Date(at * 1000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : null,
      );
    });
  }, []);

  async function signOutEverywhere(event: FormEvent) {
    event.preventDefault();
    await supabase.auth.signOut({ scope: 'global' });
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold text-slate-900">Security</h1>
      <p className="mt-1 text-sm text-slate-500">
        This session comes from Supabase Auth. A role stored in the browser is not what the API
        trusts.
      </p>
      <div className="card mt-6 space-y-2 p-4 text-sm">
        <p>
          <span className="text-slate-500">Signed in as</span>{' '}
          {admin?.email || 'Local development access'}
        </p>
        <p>
          <span className="text-slate-500">Role</span>{' '}
          {admin?.devOpen ? 'platform admin (local only)' : admin?.role}
        </p>
        <p>
          <span className="text-slate-500">Organization</span>{' '}
          {admin?.organizationId || 'All organizations'}
        </p>
        <p>
          <span className="text-slate-500">Session expires</span>{' '}
          {expires || 'Not available for local open access'}
        </p>
        <p>
          <span className="text-slate-500">Other active sessions</span> Not tracked by GreenCommute.
        </p>
        <p>
          <span className="text-slate-500">Password</span> Admins sign in with an email link. There
          is no separate password to reset.
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {admin && !admin.devOpen ? (
          <button type="button" className="btn" onClick={(event) => void signOutEverywhere(event)}>
            Sign out everywhere
          </button>
        ) : null}
        {admin?.devOpen || admin?.role === 'admin' ? (
          <Link className="btn" to="/admin/audit">
            Audit log
          </Link>
        ) : (
          <p className="text-sm text-slate-500">
            The platform audit log is only available to a super admin.
          </p>
        )}
      </div>
    </div>
  );
}
