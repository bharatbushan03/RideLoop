import { FormEvent, useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';

import { api, apiJson } from '../lib/api';

type Org = {
  id: string;
  name: string;
  status: string;
  location?: string;
  transport_hub?: string;
  users?: number;
  activeRides?: number;
  admins?: number;
  bookings?: number;
};

type Member = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  org: string;
  organization_id: string | null;
};

type InviteResult = {
  alreadyRegistered: boolean;
  emailSent: boolean;
  delivery?: string;
  code?: string;
  profile: Member;
};

type Invitation = {
  id: string;
  code: string;
  email: string | null;
  role_hint: string;
  status: string;
  created_at: string;
  expires_at: string | null;
};

type Ride = {
  id: string;
  driver: string;
  org: string;
  start: string;
  dest: string;
  date: string;
  time: string;
  seats: number;
  booked: number;
  status: string;
};

type Booking = {
  id: string;
  passenger: string;
  ride: string;
  org: string;
  driver: string;
  status: string;
};

function Page({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
      </header>
      {children}
    </div>
  );
}

function Banner({ text }: { text: string }) {
  return (
    <p className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900">
      {text}
    </p>
  );
}

function ErrorText({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {text}
    </p>
  );
}

async function downloadCsv(path: string, filename: string) {
  const response = await api(path);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || 'Could not download the file.');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function useScope() {
  const { orgId } = useParams();
  return {
    platform: !orgId,
    orgId: orgId || '',
    query: orgId ? `?org=${orgId}` : '',
  };
}

function useRows<T>(path: string) {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const limit = 50;
  useEffect(() => {
    setOffset(0);
  }, [path]);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const joiner = path.includes('?') ? '&' : '?';
    apiJson<T[] | { rows: T[]; total: number; truncated?: boolean }>(
      `${path}${joiner}limit=${limit}&offset=${offset}`,
    )
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data)) {
          setRows(data);
          setTotal(data.length);
          setTruncated(false);
        } else {
          setRows(data.rows ?? []);
          setTotal(data.total ?? data.rows?.length ?? 0);
          setTruncated(Boolean(data.truncated));
        }
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setRows([]);
        setTotal(0);
        setError(err instanceof Error ? err.message : 'Could not load data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, tick, offset]);
  return {
    rows,
    total,
    truncated,
    offset,
    limit,
    setOffset,
    error,
    loading,
    reload: () => setTick((value) => value + 1),
  };
}

function Pager({
  offset,
  limit,
  total,
  truncated,
  onPage,
}: {
  offset: number;
  limit: number;
  total: number;
  truncated?: boolean;
  onPage: (next: number) => void;
}) {
  if (!total && !truncated) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm text-slate-600">
      <span>
        {total ? `${offset + 1}–${Math.min(offset + limit, total)} of ${total}` : 'No rows'}
        {truncated ? '. The list stops at 1000.' : ''}
      </span>
      {total > limit ? (
        <span className="flex gap-2">
          <button
            type="button"
            className="btn"
            disabled={offset === 0}
            onClick={() => onPage(Math.max(0, offset - limit))}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn"
            disabled={offset + limit >= total}
            onClick={() => onPage(offset + limit)}
          >
            Next
          </button>
        </span>
      ) : null}
    </div>
  );
}

function useOne<T>(path: string) {
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiJson<T>(path)
      .then((data) => {
        if (cancelled) return;
        setValue(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setValue(null);
        setError(err instanceof Error ? err.message : 'Could not load data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, tick]);
  return { value, error, loading, reload: () => setTick((value) => value + 1) };
}

function LoadNote({
  loading,
  error,
  empty,
  noun,
  onRetry,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
  noun: string;
  onRetry: () => void;
}) {
  if (loading) return <p className="p-4 text-sm text-slate-500">Loading {noun}…</p>;
  if (error) {
    return (
      <div className="p-4">
        <ErrorText text={error} />
        <button type="button" className="btn" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }
  if (empty) return <p className="p-4 text-sm text-slate-500">No {noun} yet.</p>;
  return null;
}

type Analytics = {
  series: { d: string; users: number; rides: number; bookings: number }[];
};

type Summary = {
  organizations: number;
  members: number;
  rides: number;
  activeRides: number;
  bookings: number;
  pendingInvitations: number;
};

export function OverviewPage() {
  const { platform, query } = useScope();
  const orgs = useRows<Org>(`/api/organizations${query}`);
  const summary = useOne<Summary>(`/api/summary${query}`);
  const health = useOne<{ privileged?: boolean }>('/api/health');
  const activity = useOne<Analytics>(`/api/analytics${query}`);
  const counts = summary.value;
  const org = orgs.rows[0];
  const cards = platform
    ? [
        ['Organizations', counts?.organizations ?? 0],
        ['Members', counts?.members ?? 0],
        ['Rides', counts?.rides ?? 0],
        ['Pending invitations', counts?.pendingInvitations ?? 0],
      ]
    : [
        ['Members', counts?.members ?? 0],
        ['Active rides', counts?.activeRides ?? 0],
        ['Bookings', counts?.bookings ?? 0],
        ['Pending invitations', counts?.pendingInvitations ?? 0],
      ];
  return (
    <Page
      title={platform ? 'Platform' : org?.name || 'Organization'}
      subtitle={
        platform
          ? 'Superadmin control of every organization, member, and ride.'
          : 'This console only includes people and trips in this organization.'
      }
    >
      {health.value && health.value.privileged === false ? (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          The API key in api/.env is not the service role key, so these numbers stay empty until
          that key is replaced and the API is restarted.
        </p>
      ) : null}
      <ErrorText text={orgs.error || summary.error || activity.error} />
      {orgs.error || summary.error || activity.error ? (
        <button
          type="button"
          className="btn mb-4"
          onClick={() => {
            orgs.reload();
            summary.reload();
            activity.reload();
          }}
        >
          Retry
        </button>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={String(label)} className="card p-4">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      {platform ? (
        <div className="card mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Organization</th>
                <th>Members</th>
                <th>Active rides</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {orgs.rows.map((item) => (
                <tr key={item.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{item.name}</td>
                  <td>{item.users ?? 0}</td>
                  <td>{item.activeRides ?? 0}</td>
                  <td>{item.status}</td>
                  <td className="px-4 py-3 text-right">
                    <Link className="btn" to={`/org/${item.id}`}>
                      Open organization
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className="card mt-6 overflow-x-auto">
        <p className="px-4 pt-4 text-sm font-medium text-slate-700">Last 7 days</p>
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Day</th>
              <th>New members</th>
              <th>Rides</th>
              <th>Bookings</th>
            </tr>
          </thead>
          <tbody>
            {(activity.value?.series ?? []).slice(-7).map((day) => (
              <tr key={day.d} className="border-t border-slate-100">
                <td className="px-4 py-3">{day.d}</td>
                <td>{day.users}</td>
                <td>{day.rides}</td>
                <td>{day.bookings}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <LoadNote
          loading={activity.loading}
          error={activity.error}
          empty={!activity.loading && !activity.error && (activity.value?.series.length ?? 0) === 0}
          noun="activity"
          onRetry={activity.reload}
        />
      </div>
    </Page>
  );
}

export function OrganizationsPage() {
  const { rows, error, reload } = useRows<Org>('/api/organizations');
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setFormError(null);
    try {
      const org = await apiJson<Org>('/api/organizations', {
        method: 'POST',
        body: JSON.stringify({
          name: form.get('name'),
          transport_hub: form.get('transport_hub'),
          transport_hub_lat: form.get('transport_hub_lat'),
          transport_hub_lng: form.get('transport_hub_lng'),
          status: 'active',
        }),
      });
      const adminEmail = String(form.get('admin_email') || '').trim();
      const adminName = String(form.get('admin_name') || '').trim();
      if (adminEmail && adminName) {
        const member = await apiJson<InviteResult>('/api/profiles', {
          method: 'POST',
          body: JSON.stringify({
            full_name: adminName,
            email: adminEmail,
            organization_id: org.id,
            role_hint: 'both',
            staff_role: 'moderator',
          }),
        });
        setNotice(
          member.alreadyRegistered
            ? `${adminEmail} already had an account and is now this organization's admin.`
            : `Organization created. Invitation code ${member.code} was emailed to ${adminEmail}.`,
        );
      } else {
        setNotice(`${org.name} was created.`);
      }
      formEl.reset();
      reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create the organization.');
    }
  }

  async function setStatus(org: Org, status: string) {
    await apiJson(`/api/organizations/${org.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    reload();
  }

  return (
    <Page
      title="Organizations"
      subtitle="Create a campus or company, then invite its first administrator."
    >
      <ErrorText text={error || formError} />
      {notice ? <Banner text={notice} /> : null}
      <form onSubmit={create} className="card mb-6 grid gap-3 p-4 md:grid-cols-2">
        <input className="inp" name="name" required placeholder="Organization name" />
        <input className="inp" name="transport_hub" required placeholder="Campus or hub" />
        <input className="inp" name="transport_hub_lat" required placeholder="Latitude" />
        <input className="inp" name="transport_hub_lng" required placeholder="Longitude" />
        <input className="inp" name="admin_name" placeholder="First admin name (optional)" />
        <input
          className="inp"
          name="admin_email"
          type="email"
          placeholder="First admin email (optional)"
        />
        <button className="btn btn-p md:col-span-2" type="submit">
          Create organization
        </button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th>Hub</th>
              <th>Members</th>
              <th>Rides</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((org) => (
              <tr key={org.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{org.name}</td>
                <td>{org.location || org.transport_hub}</td>
                <td>{org.users ?? 0}</td>
                <td>{org.activeRides ?? 0}</td>
                <td>
                  <select
                    className="inp w-auto"
                    value={org.status}
                    onChange={(event) => setStatus(org, event.target.value)}
                  >
                    {['active', 'inactive', 'suspended', 'banned'].map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <Link className="btn" to={`/org/${org.id}`}>
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Page>
  );
}

export function MembersPage() {
  const { platform, orgId, query } = useScope();
  const members = useRows<Member>(`/api/profiles${query}`);
  const orgs = useRows<Org>('/api/organizations');
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setFormError(null);
    setNotice(null);
    try {
      const result = await apiJson<InviteResult>('/api/profiles', {
        method: 'POST',
        body: JSON.stringify({
          full_name: form.get('full_name'),
          email: form.get('email'),
          phone: form.get('phone'),
          role_hint: form.get('role_hint'),
          staff_role: form.get('staff_role'),
          organization_id: form.get('organization_id') || orgId,
        }),
      });
      setNotice(
        result.alreadyRegistered
          ? `${result.profile.email} is already registered. They can sign in without an invitation code.`
          : `Invitation emailed to ${result.profile.email}. First-time code: ${result.code}.`,
      );
      formEl.reset();
      members.reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add the member.');
    }
  }

  async function setStatus(member: Member, account_status: string) {
    await apiJson(`/api/profiles/${member.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ account_status }),
    });
    members.reload();
  }

  return (
    <Page
      title="Members"
      subtitle="New emails receive a one-time invitation code. Existing accounts are added without one."
    >
      <ErrorText text={members.error || formError} />
      {notice ? <Banner text={notice} /> : null}
      <form onSubmit={create} className="card mb-6 grid gap-3 p-4 md:grid-cols-2">
        <input className="inp" name="full_name" required placeholder="Full name" />
        <input className="inp" name="email" type="email" required placeholder="Email" />
        <input className="inp" name="phone" placeholder="Phone (optional)" />
        <select className="inp" name="role_hint" defaultValue="rider">
          <option value="rider">Rider</option>
          <option value="driver">Driver</option>
          <option value="both">Driver and rider</option>
        </select>
        <select className="inp" name="staff_role" defaultValue="user">
          <option value="user">Member</option>
          <option value="moderator">Organization admin</option>
          {platform ? <option value="admin">Platform admin</option> : null}
        </select>
        {platform ? (
          <select className="inp" name="organization_id" required defaultValue={orgId}>
            <option value="">Organization</option>
            {orgs.rows.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        ) : null}
        <button className="btn btn-p md:col-span-2" type="submit">
          Add member
        </button>
      </form>
      <button
        type="button"
        className="btn mb-4"
        onClick={() => {
          downloadCsv(`/api/export/profiles${query}`, 'members.csv').catch((err: unknown) => {
            setFormError(err instanceof Error ? err.message : 'Could not download the file.');
          });
        }}
      >
        Download CSV
      </button>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th>Email</th>
              <th>Organization</th>
              <th>Role</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {members.rows.map((member) => (
              <tr key={member.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{member.name}</td>
                <td>{member.email}</td>
                <td>{member.org}</td>
                <td>{member.role}</td>
                <td>
                  <select
                    className="inp w-auto"
                    value={member.status}
                    onChange={(event) => setStatus(member, event.target.value)}
                  >
                    {['invited', 'active', 'suspended', 'banned'].map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <LoadNote
          loading={members.loading}
          error={members.error}
          empty={!members.loading && !members.error && members.rows.length === 0}
          noun="members"
          onRetry={members.reload}
        />
        <Pager
          offset={members.offset}
          limit={members.limit}
          total={members.total}
          truncated={members.truncated}
          onPage={members.setOffset}
        />
      </div>
    </Page>
  );
}

export function InvitationsPage() {
  const { platform, query } = useScope();
  const { rows, error, loading, reload, offset, limit, total, truncated, setOffset } =
    useRows<Invitation>(`/api/invitations${query}`);
  return (
    <Page
      title="Invitations"
      subtitle={
        platform
          ? 'Every invitation across the platform. A code is only required the first time that email signs in.'
          : 'Invitations sent for this organization. A code is only required the first time that email signs in.'
      }
    >
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th>Expires</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-mono">{row.code}</td>
                <td>{row.email || '—'}</td>
                <td>{row.role_hint}</td>
                <td>{row.status}</td>
                <td>{row.expires_at ? new Date(row.expires_at).toLocaleDateString() : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <LoadNote
          loading={loading}
          error={error}
          empty={!loading && !error && rows.length === 0}
          noun="invitations"
          onRetry={reload}
        />
        <Pager
          offset={offset}
          limit={limit}
          total={total}
          truncated={truncated}
          onPage={setOffset}
        />
      </div>
    </Page>
  );
}

export function RidesPage() {
  const { platform, query } = useScope();
  const { rows, error, loading, reload, offset, limit, total, truncated, setOffset } =
    useRows<Ride>(`/api/rides${query}`);
  const [exportError, setExportError] = useState<string | null>(null);
  return (
    <Page title="Rides">
      <ErrorText text={exportError} />
      <button
        type="button"
        className="btn mb-4"
        onClick={() => {
          setExportError(null);
          downloadCsv(`/api/export/rides${query}`, 'rides.csv').catch((err: unknown) => {
            setExportError(err instanceof Error ? err.message : 'Could not download the file.');
          });
        }}
      >
        Download CSV
      </button>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Route</th>
              {platform ? <th>Organization</th> : null}
              <th>Driver</th>
              <th>When</th>
              <th>Seats</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((ride) => (
              <tr key={ride.id} className="border-t border-slate-100">
                <td className="px-4 py-3">
                  {ride.start} → {ride.dest}
                </td>
                {platform ? <td>{ride.org}</td> : null}
                <td>{ride.driver}</td>
                <td>
                  {ride.date} {ride.time}
                </td>
                <td>
                  {ride.booked}/{ride.seats}
                </td>
                <td>{ride.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <LoadNote
          loading={loading}
          error={error}
          empty={!loading && !error && rows.length === 0}
          noun="rides"
          onRetry={reload}
        />
        <Pager
          offset={offset}
          limit={limit}
          total={total}
          truncated={truncated}
          onPage={setOffset}
        />
      </div>
    </Page>
  );
}

export function BookingsPage() {
  const { platform, query } = useScope();
  const { rows, error, loading, reload, offset, limit, total, truncated, setOffset } =
    useRows<Booking>(`/api/bookings${query}`);
  const [exportError, setExportError] = useState<string | null>(null);
  return (
    <Page title="Bookings">
      <ErrorText text={exportError} />
      <button
        type="button"
        className="btn mb-4"
        onClick={() => {
          setExportError(null);
          downloadCsv(`/api/export/bookings${query}`, 'bookings.csv').catch((err: unknown) => {
            setExportError(err instanceof Error ? err.message : 'Could not download the file.');
          });
        }}
      >
        Download CSV
      </button>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Passenger</th>
              <th>Ride</th>
              <th>Driver</th>
              {platform ? <th>Organization</th> : null}
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((booking) => (
              <tr key={booking.id} className="border-t border-slate-100">
                <td className="px-4 py-3">{booking.passenger}</td>
                <td>{booking.ride}</td>
                <td>{booking.driver}</td>
                {platform ? <td>{booking.org}</td> : null}
                <td>{booking.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <LoadNote
          loading={loading}
          error={error}
          empty={!loading && !error && rows.length === 0}
          noun="bookings"
          onRetry={reload}
        />
        <Pager
          offset={offset}
          limit={limit}
          total={total}
          truncated={truncated}
          onPage={setOffset}
        />
      </div>
    </Page>
  );
}

type Report = {
  id: string;
  reporter: string;
  target: string;
  type: string;
  status: string;
  org: string;
  description: string;
  created: string;
};

type AuditRow = {
  id: string;
  action: string;
  created_at: string;
  actor?: { full_name?: string } | { full_name?: string }[] | null;
};

export function ReportsPage() {
  const { platform, query } = useScope();
  const { rows, error, loading, reload, offset, limit, total, truncated, setOffset } =
    useRows<Report>(`/api/reports${query}`);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function decide(id: string, status: string) {
    setFormError(null);
    setNotice(null);
    try {
      await apiJson(`/api/reports/${id}${query}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice('Report updated.');
      reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update the report.');
    }
  }

  return (
    <Page
      title="Reports"
      subtitle={
        platform
          ? 'Safety reports from every organization.'
          : 'Safety reports from this organization.'
      }
    >
      {notice ? <Banner text={notice} /> : null}
      <ErrorText text={formError} />
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Reporter</th>
              <th>About</th>
              {platform ? <th>Organization</th> : null}
              <th>Reason</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((report) => (
              <tr key={report.id} className="border-t border-slate-100">
                <td className="px-4 py-3">{report.reporter}</td>
                <td>{report.target}</td>
                {platform ? <td>{report.org}</td> : null}
                <td>{report.description || report.type}</td>
                <td>
                  <select
                    className="inp"
                    value={report.status}
                    onChange={(event) => void decide(report.id, event.target.value)}
                  >
                    <option value="open">open</option>
                    <option value="dismissed">dismissed</option>
                    <option value="actioned">actioned</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <LoadNote
          loading={loading}
          error={error}
          empty={!loading && !error && rows.length === 0}
          noun="reports"
          onRetry={reload}
        />
        <Pager
          offset={offset}
          limit={limit}
          total={total}
          truncated={truncated}
          onPage={setOffset}
        />
      </div>
    </Page>
  );
}

export function AuditPage() {
  const { rows, error, loading, reload, offset, limit, total, truncated, setOffset } =
    useRows<AuditRow>('/api/platform/audit-logs');
  return (
    <Page
      title="Audit log"
      subtitle="Platform actions recorded by the server. Organization admins cannot open this page."
    >
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">When</th>
              <th>Who</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const actor = Array.isArray(row.actor) ? row.actor[0] : row.actor;
              return (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">{new Date(row.created_at).toLocaleString()}</td>
                  <td>{actor?.full_name || '—'}</td>
                  <td>{row.action}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <LoadNote
          loading={loading}
          error={error}
          empty={!loading && !error && rows.length === 0}
          noun="audit events"
          onRetry={reload}
        />
        <Pager
          offset={offset}
          limit={limit}
          total={total}
          truncated={truncated}
          onPage={setOffset}
        />
      </div>
    </Page>
  );
}

type Announcement = {
  id: string;
  title: string;
  body: string;
  org: string;
  created: string;
};

export function AnnouncementsPage() {
  const { platform, orgId, query } = useScope();
  const { rows, error, loading, reload, offset, limit, total, truncated, setOffset } =
    useRows<Announcement>(`/api/announcements${query}`);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setFormError(null);
    setNotice(null);
    try {
      await apiJson('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: form.get('title'),
          body: form.get('body'),
          organization_id: platform ? null : orgId,
        }),
      });
      formEl.reset();
      setNotice('Announcement posted.');
      reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not post the announcement.');
    }
  }

  return (
    <Page
      title="Announcements"
      subtitle={
        platform
          ? 'Posts here are visible to every organization.'
          : 'Members of this organization see these on the home screen.'
      }
    >
      {notice ? <Banner text={notice} /> : null}
      <ErrorText text={formError} />
      <form onSubmit={(event) => void create(event)} className="card mb-6 grid gap-3 p-4">
        <input className="inp" name="title" required maxLength={120} placeholder="Title" />
        <textarea
          className="inp"
          name="body"
          required
          maxLength={2000}
          placeholder="Message"
          rows={4}
        />
        <button className="btn btn-p" type="submit">
          Post announcement
        </button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Title</th>
              {platform ? <th>Audience</th> : null}
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{row.title}</td>
                {platform ? <td>{row.org}</td> : null}
                <td>{row.body}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <LoadNote
          loading={loading}
          error={error}
          empty={!loading && !error && rows.length === 0}
          noun="announcements"
          onRetry={reload}
        />
        <Pager
          offset={offset}
          limit={limit}
          total={total}
          truncated={truncated}
          onPage={setOffset}
        />
      </div>
    </Page>
  );
}
