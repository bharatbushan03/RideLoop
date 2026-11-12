import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  Building2,
  Car,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  Mail,
  Megaphone,
  ScrollText,
  Shield,
  ShieldCheck,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';

import { useAdmin } from '../auth';
import { apiJson } from '../lib/api';
import { supabase } from '../lib/supabase';

type Org = { id: string; name: string; status: string };

const SIDEBAR_KEY = 'greencommute.sidebar';

function readSidebarOpen() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== 'closed';
  } catch {
    return true;
  }
}

const PLATFORM_NAV = [
  ['/admin', 'Overview', LayoutDashboard],
  ['/admin/organizations', 'Organizations', Building2],
  ['/admin/users', 'All members', Users],
  ['/admin/invitations', 'Invitations', Mail],
  ['/admin/rides', 'Rides', Car],
  ['/admin/leaderboard', 'Leaderboard', Trophy],
  ['/admin/bookings', 'Bookings', Ticket],
  ['/admin/reports', 'Reports', ClipboardList],
  ['/admin/verifications', 'Ride verifications', ShieldCheck],
  ['/admin/announcements', 'Announcements', Megaphone],
  ['/admin/health', 'System Health', Activity],
  ['/admin/security', 'Security', Shield],
  ['/admin/audit', 'Audit log', ScrollText],
] as const;

export default function Layout({ mode }: { mode: 'platform' | 'organization' }) {
  const { orgId } = useParams();
  const navigate = useNavigate();
  const admin = useAdmin();
  const canSwitch = Boolean(admin?.devOpen || admin?.role === 'admin');
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [orgError, setOrgError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarOpen);

  function setSidebar(next: boolean) {
    setSidebarOpen(next);
    try {
      localStorage.setItem(SIDEBAR_KEY, next ? 'open' : 'closed');
    } catch {
      // Private browsing can block storage; the toggle still works for this visit.
    }
  }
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
        [`${base}/leaderboard`, 'Leaderboard', Trophy],
        [`${base}/bookings`, 'Bookings', Ticket],
        [`${base}/reports`, 'Reports', ClipboardList],
        [`${base}/verifications`, 'Ride verifications', ShieldCheck],
        [`${base}/announcements`, 'Announcements', Megaphone],
        [`${base}/health`, 'System Health', Activity],
        [`${base}/security`, 'Security', Shield],
      ] as const);

  useEffect(() => {
    if (!canSwitch) {
      setOrgs([]);
      setOrgError(null);
      return undefined;
    }
    apiJson<Org[] | { rows: Org[] }>('/api/organizations')
      .then((payload) => {
        setOrgs(Array.isArray(payload) ? payload : payload.rows);
        setOrgError(null);
      })
      .catch((err: unknown) => {
        setOrgs([]);
        setOrgError(err instanceof Error ? err.message : 'Could not load organizations.');
      });
  }, [canSwitch]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800 md:flex-row">
      <aside
        id="admin-sidebar"
        className={`relative z-20 flex w-full shrink-0 flex-col border-b border-slate-200 bg-white md:fixed md:inset-y-0 md:left-0 md:w-72 md:border-b-0 md:border-r ${
          sidebarOpen ? '' : 'hidden'
        }`}
      >
        <button
          type="button"
          className="absolute right-3 top-5 z-30 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 md:right-0 md:top-6 md:translate-x-1/2 md:rounded-full"
          aria-expanded={sidebarOpen}
          aria-controls="admin-sidebar"
          aria-label="Close sidebar"
          onClick={() => setSidebar(false)}
        >
          <ChevronLeft size={16} />
        </button>
        <div className="px-5 py-5 pr-14 md:pr-5">
          <p className="text-lg font-semibold text-slate-900">GreenCommute</p>
          <p
            className={`mt-1 text-xs font-medium ${platform ? 'text-indigo-700' : 'text-teal-700'}`}
          >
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
        <nav className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3" aria-label="Main">
          {items.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin' || to === base}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                  isActive
                    ? platform
                      ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                      : 'border-teal-200 bg-teal-50 text-teal-800'
                    : 'border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50'
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4 text-sm">
          <p className="font-medium">
            {admin?.name || (platform ? 'All organizations' : current?.name || 'Organization')}
          </p>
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
      {sidebarOpen ? null : (
        <div className="sticky top-0 z-30 border-b border-slate-200 bg-white px-3 py-2 md:fixed md:left-0 md:top-6 md:border-0 md:bg-transparent md:p-0">
          <button
            type="button"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-600 shadow-sm hover:bg-slate-50 md:w-6 md:justify-center md:rounded-l-none md:rounded-r-lg md:border-l-0 md:px-0"
            aria-expanded={sidebarOpen}
            aria-controls="admin-sidebar"
            aria-label="Open sidebar"
            onClick={() => setSidebar(true)}
          >
            <ChevronRight size={16} />
            <span className="md:sr-only">Open sidebar</span>
          </button>
        </div>
      )}
      <main className={`ml-0 min-w-0 flex-1 p-4 sm:p-6 ${sidebarOpen ? 'md:ml-72' : 'md:ml-0'}`}>
        <Outlet />
      </main>
    </div>
  );
}
