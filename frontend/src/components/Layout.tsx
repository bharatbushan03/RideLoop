import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import { Building2, Car, ClipboardList, LayoutDashboard, Mail, Megaphone, ScrollText, Ticket, Users } from 'lucide-react';

import { useAdmin } from '../auth';
import { apiJson } from '../lib/api';
import { supabase } from '../lib/supabase';

type Org = { id: string; name: string; status: string };

const PLATFORM_NAV = [
  ['/admin', 'Overview', LayoutDashboard],
  ['/admin/organizations', 'Organizations', Building2],
  ['/admin/users', 'All members', Users],
  ['/admin/invitations', 'Invitations', Mail],
  ['/admin/rides', 'Rides', Car],
  ['/admin/bookings', 'Bookings', Ticket],
  ['/admin/reports', 'Reports', ClipboardList],
  ['/admin/announcements', 'Announcements', Megaphone],
  ['/admin/audit', 'Audit log', ScrollText],
] as const;

export default function Layout({ mode }: { mode: 'platform' | 'organization' }) {
  const { orgId } = useParams();
  const navigate = useNavigate();
  const admin = useAdmin();
  const canSwitch = Boolean(admin?.devOpen || admin?.role === 'admin');
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [orgError, setOrgError] = useState<string | null>(null);
  const platform = mode === 'platform';
  const current = orgs.find((org) => org.id === orgId);
  const base = platform ? '' : `/org/${orgId}`;
  const items = platform
    ? PLATFORM_NAV
    : ([
        [`${base}`, 'Overview', LayoutDashboard],
        [`${base}/users`, 'Members', Users],
        [`${base}/invitations`, 'Invitations', Mail],
        [`${base}/rides`, 'Rides', Car],
        [`${base}/bookings`, 'Bookings', Ticket],
        [`${base}/reports`, 'Reports', ClipboardList],
        [`${base}/announcements`, 'Announcements', Megaphone],
      ] as const);

  useEffect(() => {
    apiJson<Org[] | { rows: Org[] }>('/api/organizations')
      .then((payload) => {
        setOrgs(Array.isArray(payload) ? payload : payload.rows);
        setOrgError(null);
      })
      .catch((err: unknown) => {
        setOrgs([]);
        setOrgError(err instanceof Error ? err.message : 'Could not load organizations.');
      });
  }, []);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800">
      <aside className="flex w-72 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="px-5 py-5">
          <p className="text-lg font-semibold text-slate-900">RideLoop</p>
          <p className={`mt-1 text-xs font-medium ${platform ? 'text-indigo-700' : 'text-teal-700'}`}>
            {platform ? 'Superadmin · entire application' : 'Organization admin'}
          </p>
        </div>
        {canSwitch ? (
          <div className="px-4 pb-3">
            <label className="mb-1 block text-xs text-slate-500" htmlFor="workspace">
              Workspace
            </label>
            <select
              id="workspace"
              className="inp"
              value={platform ? '' : orgId}
              onChange={(event) => {
                const next = event.target.value;
                navigate(next ? `/org/${next}` : '/admin');
              }}
            >
              <option value="">Platform</option>
              {orgs.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
            {orgError ? <p className="mt-2 text-xs text-red-600">{orgError}</p> : null}
          </div>
        ) : null}
        <nav className="flex-1 space-y-1 px-3" aria-label="Main">
          {items.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin' || to === base}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                  isActive
                    ? platform
                      ? 'bg-indigo-50 text-indigo-800'
                      : 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50'
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4 text-sm">
          <p className="font-medium">{admin?.name || (platform ? 'All organizations' : current?.name || 'Organization')}</p>
          <p className="text-xs text-slate-500">
            {admin?.devOpen
              ? 'Local development access. Production requires a signed-in admin.'
              : platform
                ? 'Create organizations and see every campus.'
                : 'Members, rides, and invites for this organization only.'}
          </p>
          {admin && !admin.devOpen ? (
            <button
              type="button"
              className="btn mt-3"
              onClick={() => {
                void supabase.auth.signOut();
              }}
            >
              Sign out
            </button>
          ) : null}
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-6">
        <Outlet />
      </main>
    </div>
  );
}
