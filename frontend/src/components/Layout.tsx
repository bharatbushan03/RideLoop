import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  Building2,
  Car,
  Bell,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  Leaf,
  Mail,
  Megaphone,
  ScrollText,
  Search,
  Shield,
  ShieldCheck,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';

import { useAdmin } from '../auth';
import { apiJson } from '../lib/api';
import { DEMO_ORGANIZATIONS } from '../lib/demo-data';

type Org = {
  id: string;
  name: string;
  status: string;
  logoUrl?: string | null;
};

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
  ['/admin/users', 'All Members', Users],
  ['/admin/invitations', 'Invitations', Mail],
  ['/admin/rides', 'Rides', Car],
  ['/admin/leaderboard', 'Leaderboard', Trophy],
  ['/admin/bookings', 'Booking', Ticket],
  ['/admin/reports', 'Reports', ClipboardList],
  ['/admin/verifications', 'Ride Verifications', ShieldCheck],
  ['/admin/announcements', 'Announcements', Megaphone],
  ['/admin/health', 'System Health', Activity],
  ['/admin/security', 'Security', Shield],
  ['/admin/audit', 'Audit Log', ScrollText],
] as const;

export default function Layout({ mode }: { mode: 'platform' | 'organization' }) {
  const { orgId } = useParams();
  const navigate = useNavigate();
  const admin = useAdmin();
  const adminName = admin?.name || 'Bharat Lashotra';
  const initials = (() => {
    const parts = adminName.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return adminName.slice(0, 2).toUpperCase();
  })();
  const canSwitch = Boolean((admin?.devOpen || admin?.role === 'admin') && !admin?.organizationId);
  const [orgs, setOrgs] = useState<Org[]>(DEMO_ORGANIZATIONS);
  const [orgError, setOrgError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarOpen);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  function setSidebar(next: boolean) {
    setSidebarOpen(next);
    try {
      localStorage.setItem(SIDEBAR_KEY, next ? 'open' : 'closed');
    } catch {
      // Private browsing can block storage; the toggle still works for this visit.
    }
  }
  const platform = mode === 'platform';
  const current = orgs.find((org) => org.id === orgId) || DEMO_ORGANIZATIONS.find((org) => org.id === orgId);
  const base = platform ? '' : `/org/${orgId}`;

  useEffect(() => {
    if (admin?.organizationId && (platform || orgId !== admin.organizationId)) {
      navigate(`/org/${admin.organizationId}`, { replace: true });
    }
  }, [admin?.organizationId, navigate, orgId, platform]);

  const items = platform
    ? PLATFORM_NAV
    : ([
        [`${base}`, 'Overview', LayoutDashboard],
        [`${base}/users`, 'Members', Users],
        [`${base}/invitations`, 'Invitations', Mail],
        [`${base}/rides`, 'Rides', Car],
        [`${base}/leaderboard`, 'Leaderboard', Trophy],
        [`${base}/bookings`, 'Booking', Ticket],
        [`${base}/reports`, 'Reports', ClipboardList],
        [`${base}/verifications`, 'Ride Verifications', ShieldCheck],
        [`${base}/announcements`, 'Announcements', Megaphone],
        [`${base}/health`, 'System Health', Activity],
        [`${base}/security`, 'Security', Shield],
      ] as const);
  useEffect(() => {
    function closeAccountMenu(event: MouseEvent) {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    }
    document.addEventListener('mousedown', closeAccountMenu);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeAccountMenu);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  useEffect(() => {
    if (!canSwitch) {
      const targetOrgId = orgId || admin?.organizationId;
      if (!targetOrgId) {
        setOrgs([]);
        setOrgError(null);
        return undefined;
      }
      apiJson<Org[] | { rows: Org[] }>(`/api/organizations?org=${encodeURIComponent(targetOrgId)}`)
        .then((payload) => {
          setOrgs(Array.isArray(payload) ? payload : payload.rows);
          setOrgError(null);
        })
        .catch(() => {
          setOrgs(DEMO_ORGANIZATIONS.filter((org) => org.id === targetOrgId));
        });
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
  }, [admin?.organizationId, canSwitch, orgId]);

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f8f7] text-slate-800 md:flex-row">
      <aside
        id="admin-sidebar"
        className={`relative z-40 flex w-full shrink-0 flex-col border-b border-slate-800 bg-[#082327] md:fixed md:inset-y-0 md:left-0 md:w-[240px] md:border-b-0 md:border-r md:border-emerald-950/40 ${
          sidebarOpen ? '' : 'hidden'
        }`}
      >
        <div className="flex h-[72px] items-center px-5">
          {platform ? (
            <div
              className="flex items-center gap-2.5 cursor-pointer"
              onClick={() => navigate('/admin')}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm ring-1 ring-white/10">
                <Leaf size={22} fill="currentColor" strokeWidth={1.4} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[18px] font-bold leading-none tracking-tight text-white">GreenCommute</p>
                <p className="mt-1 text-[11px] font-medium tracking-wide text-emerald-300/80">CarPooling Platform Admin</p>
              </div>
            </div>
          ) : (
            <div
              className="flex items-center gap-2.5 cursor-pointer min-w-0"
              onClick={() => navigate(`/org/${orgId}`)}
            >
              {current?.logoUrl ? (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-sm ring-1 ring-white/20">
                  <img
                    src={current.logoUrl}
                    alt={current.name}
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm ring-1 ring-white/10">
                  <Building2 size={20} />
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-[16px] font-bold leading-none tracking-tight text-white" title={current?.name}>
                  {current?.name || 'Organization'}
                </p>
                <p className="mt-1 text-[11px] font-medium tracking-wide text-emerald-300/80">CarPooling Organization</p>
              </div>
            </div>
          )}
        </div>
        {canSwitch ? (
          <div className="hidden px-3 pb-3 md:block">
            <select
              id="workspace"
              className="h-10 w-full rounded-lg border border-emerald-900/60 bg-[#0c2f35] px-3 text-[13px] font-medium text-slate-100 shadow-sm outline-none transition focus:border-emerald-500"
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
        <nav
          className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2 [&::-webkit-scrollbar]:hidden"
          aria-label="Main"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {items.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin' || to === base}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-all ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-emerald-950/30 hover:text-white'
                }`
              }
              onClick={() => {
                if (window.innerWidth < 768) setSidebar(false);
              }}
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-emerald-950/40 p-3">
          <div
            className="flex items-center justify-between rounded-xl p-2 transition-colors hover:bg-emerald-950/40 cursor-pointer"
            onClick={() => navigate(platform ? '/admin/profile' : `/org/${orgId}/profile`)}
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-white ring-2 ring-emerald-500/20">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white leading-tight">{adminName}</p>
                <p className="text-[11px] text-slate-400">
                  {platform ? 'Platform Admin' : `${current?.name || 'Organization'} Admin`}
                </p>
              </div>
            </div>
            <ChevronDown size={14} className="text-slate-400" />
          </div>
        </div>
      </aside>
      <header
        className={`fixed right-0 top-0 z-30 hidden h-14 items-center justify-between border-b border-slate-200/80 bg-white/95 px-6 backdrop-blur-xs md:flex ${
          sidebarOpen ? 'left-[240px]' : 'left-0'
        }`}
      >
        <div className="w-80" />
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100"
            aria-label="Notifications"
          >
            <Bell size={18} />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full border-2 border-white bg-rose-500" />
          </button>
          <div className="h-6 w-px bg-slate-200" />
          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              className="flex items-center gap-2 rounded-full transition-all hover:ring-2 hover:ring-emerald-500/30"
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              onClick={() => setAccountMenuOpen((value) => !value)}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white shadow-xs">
                {initials}
              </span>
            </button>
            {accountMenuOpen ? (
              <div
                className="absolute right-0 top-12 z-50 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
                role="menu"
              >
                <div className="border-b border-slate-100 px-3 py-2">
                  <p className="text-xs font-semibold text-slate-900">{adminName}</p>
                  <p className="text-[11px] text-slate-500">{admin?.email || 'bharat.lashotra@rideloop.in'}</p>
                </div>
                <button
                  type="button"
                  className="mt-1 flex w-full rounded-lg px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    navigate(platform ? '/admin/profile' : `/org/${orgId}/profile`);
                  }}
                >
                  Profile
                </button>
                <button
                  type="button"
                  className="flex w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 transition-colors hover:bg-red-50"
                  role="menuitem"
                  onClick={() => window.location.assign('/sign-in')}
                >
                  Logout
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>
      <div className="fixed left-0 right-0 top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
        <div className="flex items-center gap-2">
          {platform ? (
            <>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
                <Leaf size={17} fill="currentColor" strokeWidth={1.5} />
              </span>
              <span className="text-sm font-bold leading-tight text-slate-900">
                <span className="block">GreenCommute</span>
                <span className="block text-[10px] font-medium text-emerald-700">CarPooling</span>
              </span>
            </>
          ) : current?.logoUrl ? (
            <>
              <img
                src={current.logoUrl}
                alt={`${current.name} logo`}
                className="h-8 max-w-[40px] rounded object-contain"
              />
              <span className="max-w-[150px] text-sm font-bold leading-tight text-slate-900">
                <span className="block truncate">{current.name}</span>
                <span className="block text-[10px] font-medium text-emerald-700">CarPooling</span>
              </span>
            </>
          ) : (
            <span className="max-w-[150px] text-sm font-bold leading-tight text-slate-900">
              <span className="block truncate">{current?.name || 'Organization'}</span>
              <span className="block text-[10px] font-medium text-emerald-700">CarPooling</span>
            </span>
          )}
        </div>
        <span className="max-w-[150px] truncate text-sm font-medium text-slate-700">
          {adminName}
        </span>
      </div>
      <main
        className={`ml-0 min-w-0 flex-1 px-4 pt-[64px] pb-10 sm:px-6 sm:pt-[68px] ${
          sidebarOpen ? 'md:ml-[240px] md:pt-[68px]' : 'md:ml-0 md:pt-[68px]'
        }`}
      >
        <Outlet />
      </main>
    </div>
  );
}
