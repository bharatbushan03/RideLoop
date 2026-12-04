import { FormEvent, useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpDown,
  AlertTriangle,
  BarChart3,
  Building2,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Crosshair,
  Download,
  Filter,
  Fuel,
  Leaf,
  MapPin,
  Minus,
  MoreHorizontal,
  MoreVertical,
  Play,
  Plus,
  Route,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Ticket,
  TreePine,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';

import { useAdmin } from '../auth';
import { CreateOrganizationModal } from '../components/CreateOrganizationModal';
import { BulkInviteMemberModal } from '../components/BulkInviteMemberModal';
import { DashboardMap } from '../components/DashboardMap';
import { PotholeMap } from '../components/PotholeMap';
import { PlatformLiveMap } from '../components/PlatformLiveMap';
import { AdminRoleBadge, InviteMemberModal } from '../components/InviteMemberModal';
import { api, apiJson } from '../lib/api';
import {
  DEMO_BOOKINGS as SHARED_DEMO_BOOKINGS,
  DEMO_MEMBERS,
  DEMO_ORGANIZATIONS,
  DEMO_POTHOLE_DETECTIONS,
  DEMO_REPORTS,
  DEMO_RIDES as SHARED_DEMO_RIDES,
  ORG_ANALYTICS_SERIES,
  ORG_GREEN_IMPACT,
  ORG_SUMMARY_COUNTS,
  emptyOrgAnalyticsSeries,
  sumPlatformAnalyticsSeries,
  sumPlatformGreenImpact,
  sumPlatformSummary,
} from '../lib/demo-data';

type Org = {
  id: string;
  name: string;
  status: string;
  logoUrl?: string | null;
  location?: string;
  transport_hub?: string;
  users?: number;
  rides?: number;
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

type Invitation = {
  id: string;
  code: string;
  email: string | null;
  role_hint: string;
  status: string;
  created_at: string;
  expires_at: string | null;
  organization_id?: string | null;
};

type Ride = {
  id: string;
  driver: string;
  org: string;
  organization_id?: string;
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
  organization_id?: string;
  driver: string;
  date?: string;
  seats?: number;
  status: string;
};

const UI_ORGANIZATIONS: Org[] = DEMO_ORGANIZATIONS;

const MEMBER_AVATARS: Record<string, string> = {
  'user-aarav': 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80',
  'user-diya': 'https://plus.unsplash.com/premium_photo-1661630621969-6d9faac03f9f?auto=format&fit=crop&w=256&q=80',
  'user-rohan': 'https://plus.unsplash.com/premium_photo-1691030256264-59cdf9414ed1?auto=format&fit=crop&w=256&q=80',
  'user-sneha': 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
  'user-kabir': 'https://plus.unsplash.com/premium_photo-1682092603230-1ce7cf8ca451?auto=format&fit=crop&w=256&q=80',
  'aarav sharma': 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80',
  'aarav s.': 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80',
  'diya kapoor': 'https://plus.unsplash.com/premium_photo-1661630621969-6d9faac03f9f?auto=format&fit=crop&w=256&q=80',
  'rohan mehta': 'https://plus.unsplash.com/premium_photo-1691030256264-59cdf9414ed1?auto=format&fit=crop&w=256&q=80',
  'rohan m.': 'https://plus.unsplash.com/premium_photo-1691030256264-59cdf9414ed1?auto=format&fit=crop&w=256&q=80',
  'sneha patel': 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
  'sneha p.': 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
  'kabir singh': 'https://plus.unsplash.com/premium_photo-1682092603230-1ce7cf8ca451?auto=format&fit=crop&w=256&q=80',
  'kabir s.': 'https://plus.unsplash.com/premium_photo-1682092603230-1ce7cf8ca451?auto=format&fit=crop&w=256&q=80',
};

const PROFESSIONAL_AVATARS_MEN = [
  'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80',
  'https://plus.unsplash.com/premium_photo-1691030256264-59cdf9414ed1?auto=format&fit=crop&w=256&q=80',
  'https://plus.unsplash.com/premium_photo-1682092603230-1ce7cf8ca451?auto=format&fit=crop&w=256&q=80',
  'https://plus.unsplash.com/premium_photo-1682430700877-d85b273bc253?auto=format&fit=crop&w=256&q=80',
  'https://plus.unsplash.com/premium_photo-1682096592504-5bc960bea6d7?auto=format&fit=crop&w=256&q=80',
];

const PROFESSIONAL_AVATARS_WOMEN = [
  'https://plus.unsplash.com/premium_photo-1661630621969-6d9faac03f9f?auto=format&fit=crop&w=256&q=80',
  'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
  'https://plus.unsplash.com/premium_photo-1682089810582-f7b200217b67?auto=format&fit=crop&w=256&q=80',
  'https://plus.unsplash.com/premium_photo-1682092016074-b136e1acb26e?auto=format&fit=crop&w=256&q=80',
  'https://plus.unsplash.com/premium_photo-1683140908202-a8741a87045a?auto=format&fit=crop&w=256&q=80',
];

const UI_MEMBERS: Member[] = DEMO_MEMBERS;
const DEMO_RIDES: Ride[] = SHARED_DEMO_RIDES;
const DEMO_BOOKINGS: Booking[] = SHARED_DEMO_BOOKINGS;

const ORG_OVERVIEW_ROUTES: Record<
  string,
  {
    recentRides: Array<{ id: string; route: string; status: string; time: string; badgeColor: string }>;
    topRoutes: Array<{ rank: number; route: string; percent: number }>;
  }
> = {
  'org-miet': {
    recentRides: [
      { id: 'miet-1', route: 'MIET Jammu → Jammu City', status: 'Ongoing', time: '2h ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
      { id: 'miet-2', route: 'Janipur → MIET Campus', status: 'Completed', time: '3h ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
      { id: 'miet-3', route: 'MIET Jammu → Kathua', status: 'Upcoming', time: '5h ago', badgeColor: 'bg-sky-50 text-sky-700 border-sky-200' },
      { id: 'miet-4', route: 'Bari Brahmana → MIET Campus', status: 'Completed', time: '1d ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    ],
    topRoutes: [
      { rank: 1, route: 'MIET Jammu → Jammu City', percent: 42 },
      { rank: 2, route: 'Janipur → MIET Campus', percent: 28 },
      { rank: 3, route: 'MIET Jammu → Kathua', percent: 18 },
      { rank: 4, route: 'Bari Brahmana → MIET Campus', percent: 12 },
    ],
  },
  'org-jammu': {
    recentRides: [
      { id: 'ju-1', route: 'Trikuta Nagar → Jammu University', status: 'Completed', time: '1h ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
      { id: 'ju-2', route: 'Janipur → Jammu University', status: 'Upcoming', time: '4h ago', badgeColor: 'bg-sky-50 text-sky-700 border-sky-200' },
      { id: 'ju-3', route: 'Jammu University → Samba', status: 'Completed', time: '1d ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    ],
    topRoutes: [
      { rank: 1, route: 'Trikuta Nagar → Jammu University', percent: 38 },
      { rank: 2, route: 'Janipur → Jammu University', percent: 32 },
      { rank: 3, route: 'Jammu University → Samba', percent: 20 },
    ],
  },
  'org-gcet': {
    recentRides: [
      { id: 'gcet-1', route: 'Bantalab → GCET College', status: 'Ongoing', time: '2h ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
      { id: 'gcet-2', route: 'Channi Himmat → GCET College', status: 'Completed', time: '5h ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    ],
    topRoutes: [
      { rank: 1, route: 'Bantalab → GCET College', percent: 46 },
      { rank: 2, route: 'Channi Himmat → GCET College', percent: 34 },
    ],
  },
  'org-niet': {
    recentRides: [
      { id: 'niet-1', route: 'Bahu Plaza → NIET Jammu', status: 'Upcoming', time: '3h ago', badgeColor: 'bg-sky-50 text-sky-700 border-sky-200' },
      { id: 'niet-2', route: 'Gandhi Nagar → NIET Jammu', status: 'Completed', time: '1d ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    ],
    topRoutes: [
      { rank: 1, route: 'Bahu Plaza → NIET Jammu', percent: 52 },
      { rank: 2, route: 'Gandhi Nagar → NIET Jammu', percent: 30 },
    ],
  },
  'org-gmc': {
    recentRides: [
      { id: 'gmc-1', route: 'Gandhi Nagar → GMC Jammu', status: 'Ongoing', time: '1h ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
      { id: 'gmc-2', route: 'Bakshi Nagar → GMC Jammu', status: 'Completed', time: '6h ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    ],
    topRoutes: [
      { rank: 1, route: 'Gandhi Nagar → GMC Jammu', percent: 56 },
      { rank: 2, route: 'Bakshi Nagar → GMC Jammu', percent: 32 },
    ],
  },
};

const PLATFORM_RECENT_RIDES = [
  { id: '1', route: 'MIET Jammu → Jammu City', status: 'Ongoing', time: '2h ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: '2', route: 'Trikuta Nagar → Jammu University', status: 'Completed', time: '3h ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: '3', route: 'Bantalab → GCET College', status: 'Upcoming', time: '5h ago', badgeColor: 'bg-sky-50 text-sky-700 border-sky-200' },
  { id: '4', route: 'Bahu Plaza → NIET Jammu', status: 'Completed', time: '1d ago', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
];

const PLATFORM_TOP_ROUTES = [
  { rank: 1, route: 'MIET Jammu → Jammu City', percent: 34 },
  { rank: 2, route: 'Trikuta Nagar → Jammu University', percent: 26 },
  { rank: 3, route: 'Bantalab → GCET College', percent: 22 },
  { rank: 4, route: 'Bahu Plaza → NIET Jammu', percent: 18 },
];

function getScopedSummaryFallback(platform: boolean, orgId: string) {
  if (platform) return sumPlatformSummary();
  return ORG_SUMMARY_COUNTS[orgId] ?? { members: 0, rides: 0, activeRides: 0, bookings: 0 };
}

function getScopedImpactFallback(platform: boolean, orgId: string) {
  if (platform) return sumPlatformGreenImpact();
  return (
    ORG_GREEN_IMPACT[orgId] ?? {
      trips: 0,
      netFuelSavedLitres: 0,
      netAvoidedCo2eKg: 0,
      vehicleTripsAvoided: 0,
      treesEquivalent: 0,
      energySavedKwh: 0,
    }
  );
}

function getScopedAnalyticsFallback(platform: boolean, orgId: string) {
  if (platform) return sumPlatformAnalyticsSeries();
  return ORG_ANALYTICS_SERIES[orgId] ?? emptyOrgAnalyticsSeries();
}

function PersonAvatar({ name, id, size = 'md' }: { name: string; id?: string; size?: 'sm' | 'md' | 'lg' }) {
  const normalized = name.trim().toLowerCase();
  const firstName = normalized.split(' ')[0].replace(/[^a-z]/g, '');
  const hash = Math.abs([...normalized].reduce((acc, char) => ((acc << 5) - acc + char.charCodeAt(0)) | 0, 0));
  const pool = hash % 2 === 0 ? PROFESSIONAL_AVATARS_WOMEN : PROFESSIONAL_AVATARS_MEN;
  const avatarUrl =
    (id && MEMBER_AVATARS[id]) ||
    MEMBER_AVATARS[`user-${firstName}`] ||
    MEMBER_AVATARS[normalized] ||
    pool[hash % pool.length];
  const sizeClass = size === 'lg' ? 'h-12 w-12' : size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
  return (
    <img
      src={avatarUrl}
      alt=""
      className={`${sizeClass} shrink-0 rounded-full border border-white bg-slate-100 object-cover shadow-sm`}
    />
  );
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const tone =
    ['active', 'accepted', 'completed', 'actioned', 'healthy', 'verified'].includes(normalized)
      ? 'bg-emerald-50 text-emerald-700'
      : ['pending', 'upcoming', 'invited', 'scheduled', 'open', 'degraded'].includes(normalized)
        ? 'bg-amber-50 text-amber-700'
        : ['inactive', 'cancelled', 'suspended', 'banned', 'dismissed', 'unhealthy'].includes(normalized)
          ? 'bg-red-50 text-red-700'
          : 'bg-slate-100 text-slate-600';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{status}</span>;
}

function Page({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl">
      <header className="mb-5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] font-bold tracking-tight text-slate-900">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-3">{actions}</div> : null}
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
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    const joiner = path.includes('?') ? '&' : '?';
      apiJson<T[] | { rows: T[]; total: number; truncated?: boolean }>(
        `${path}${joiner}limit=${limit}&offset=${offset}`,
        { signal: controller.signal },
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
        if (cancelled || controller.signal.aborted) return;
        setRows([]);
        setTotal(0);
        setError(err instanceof Error ? err.message : 'Could not load data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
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
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    apiJson<T>(path, { signal: controller.signal })
      .then((data) => {
        if (cancelled) return;
        setValue(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return;
        setValue(null);
        setError(err instanceof Error ? err.message : 'Could not load data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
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

type GreenImpact = {
  summary: {
    trips: number;
    netFuelSavedLitres: number;
    netAvoidedCo2eKg: number;
    vehicleTripsAvoided: number;
  };
  labels: { fuel: string; co2e: string; uncertainty?: string };
  methodologyVersion: string;
};

function DashboardTrend({ activity }: { activity: Analytics | null }) {
  const data = (activity?.series ?? []).map((day) => ({
    ...day,
    label: new Date(`${day.d}T00:00:00`).toLocaleDateString('en-IN', {
      weekday: 'short',
    }),
  }));
  return (
    <div className="min-w-0">
      <div className="mt-5 h-56">
        {data.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="ridesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <Tooltip
                contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
                labelStyle={{ color: '#334155', fontWeight: 600 }}
              />
              <Area type="monotone" dataKey="rides" name="Rides" stroke="#059669" strokeWidth={2.5} fill="url(#ridesFill)" />
              <Area type="monotone" dataKey="bookings" name="Bookings" stroke="#60a5fa" strokeWidth={2} fill="none" />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Activity data is not available yet.
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-brand-600" />Rides</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-blue-400" />Bookings</span>
      </div>
    </div>
  );
}

function DashboardBreakdown({ organizations }: { organizations: Org[] }) {
  const data = organizations.slice(0, 5).map((organization) => ({
    name: organization.name.replace(' Campus', '').replace(' University', ''),
    rides: organization.activeRides ?? 0,
  }));
  return (
    <div className="card min-w-0 p-5">
      <h2 className="font-semibold text-slate-900">Traffic by hub</h2>
      <p className="mt-1 text-xs text-slate-500">Active rides across GreenCommute locations</p>
      <div className="mt-5 h-56">
        {data.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }}>
              <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <YAxis type="category" dataKey="name" width={86} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip cursor={{ fill: '#f0fdf4' }} contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
              <Bar dataKey="rides" name="Active rides" fill="#34d399" radius={[0, 5, 5, 0]} barSize={18} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">No hub data available.</div>
        )}
      </div>
    </div>
  );
}

function ActivityTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value: number; dataKey: string; name: string }>;
  label?: string;
}) {
  if (active && payload && payload.length) {
    const total = payload.find((p) => p.dataKey === 'totalRides')?.value ?? 0;
    const completed = payload.find((p) => p.dataKey === 'completedRides')?.value ?? 0;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return (
      <div className="rounded-xl border border-slate-200/90 bg-white/95 p-3 text-xs shadow-lg backdrop-blur-xs">
        <p className="font-bold text-slate-800">{label}</p>
        <div className="mt-2 space-y-1">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="h-2 w-2 rounded-full bg-emerald-700" />
              Total Rides:
            </span>
            <span className="font-bold text-slate-900">{total.toLocaleString('en-IN')}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Completed:
            </span>
            <span className="font-bold text-emerald-700">{completed.toLocaleString('en-IN')}</span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4 border-t border-slate-100 pt-1 text-[11px]">
            <span className="text-slate-500">Completion Rate:</span>
            <span className="font-bold text-emerald-600">{rate}%</span>
          </div>
        </div>
      </div>
    );
  }
  return null;
}

export function OverviewPage() {
  const { platform, orgId, query } = useScope();
  const navigate = useNavigate();
  const orgs = useRows<Org>(`/api/organizations${query}`);
  const summary = useOne<Summary>(`/api/summary${query}`);
  const health = useOne<{ privileged?: boolean }>('/api/health');
  const activity = useOne<Analytics>(`/api/analytics${query}`);
  const greenImpact = useOne<GreenImpact>(`/api/green-impact${query}`);
  const counts = summary.value;

  const currentOrg = !platform
    ? orgs.rows.find((item) => item.id === orgId) || DEMO_ORGANIZATIONS.find((item) => item.id === orgId)
    : null;
  const scopeBase = platform ? '/admin' : `/org/${orgId}`;

  // Org-aware fallback counts: platform totals = exact sum of all orgs; org = that org's count
  const fallbackSummary = getScopedSummaryFallback(platform, orgId);
  const totalUsers = counts?.members ?? fallbackSummary.members;
  const totalRides = counts?.rides ?? fallbackSummary.rides;
  const activeRides = counts?.activeRides ?? fallbackSummary.activeRides;
  const completedRides = counts?.bookings ?? fallbackSummary.bookings;

  // Top 4 Metric Cards matching the exact uploaded design
  // Strict rule: Icon must come first, then name in bold (Capitalized), then value
  const metricCards = [
    {
      id: 'users',
      name: 'Total Users',
      value: typeof totalUsers === 'number' ? totalUsers.toLocaleString('en-IN') : totalUsers,
      trend: '12%',
      icon: Users,
      iconColor: 'text-emerald-700',
      iconBg: 'bg-emerald-100',
    },
    {
      id: 'rides',
      name: 'Total Rides',
      value: typeof totalRides === 'number' ? totalRides.toLocaleString('en-IN') : totalRides,
      trend: '18%',
      icon: Car,
      iconColor: 'text-blue-700',
      iconBg: 'bg-blue-100',
    },
    {
      id: 'active',
      name: 'Active Rides',
      value: typeof activeRides === 'number' ? activeRides.toLocaleString('en-IN') : activeRides,
      trend: '8%',
      icon: Play,
      iconColor: 'text-emerald-700',
      iconBg: 'bg-emerald-100',
      fillIcon: true,
    },
    {
      id: 'completed',
      name: 'Completed Rides',
      value: typeof completedRides === 'number' ? completedRides.toLocaleString('en-IN') : completedRides,
      trend: '15%',
      icon: CheckCircle2,
      iconColor: 'text-purple-700',
      iconBg: 'bg-purple-100',
    },
  ];

  // Ride Activity Overview chart data scoped by platform or org
  const rawSeries =
    activity.value?.series && activity.value.series.length > 0
      ? activity.value.series
      : getScopedAnalyticsFallback(platform, orgId);
  const rideActivityData = rawSeries.map((day) => ({
    date: new Date(`${day.d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    totalRides: day.rides,
    completedRides: day.bookings,
  }));

  // Environmental impact scoped by platform or org
  const fallbackImpact = getScopedImpactFallback(platform, orgId);
  const impactSummary = greenImpact.value?.summary as
    | (GreenImpact['summary'] & { treesEquivalent?: number; energySavedKwh?: number })
    | undefined;
  const co2SavedKg = impactSummary?.netAvoidedCo2eKg ?? fallbackImpact.netAvoidedCo2eKg;
  const fuelSavedLitres = impactSummary?.netFuelSavedLitres ?? fallbackImpact.netFuelSavedLitres;
  const treesEquivalent = impactSummary?.treesEquivalent ?? fallbackImpact.treesEquivalent;
  const energySavedKwh = impactSummary?.energySavedKwh ?? fallbackImpact.energySavedKwh;

  // Recent Rides and Top Routes strictly scoped to current organization when !platform
  const orgScopedRoutes = !platform && orgId ? ORG_OVERVIEW_ROUTES[orgId] : null;
  const recentRides = platform ? PLATFORM_RECENT_RIDES : (orgScopedRoutes?.recentRides ?? []);
  const topRoutes = platform ? PLATFORM_TOP_ROUTES : (orgScopedRoutes?.topRoutes ?? []);

  return (
    <div className="mx-auto max-w-[1500px] space-y-4 pb-8">
      {/* Top Banner: Admin Dashboard */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 shadow-xs">
            <ShieldCheck size={24} />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 leading-tight">
              {platform ? 'Admin Dashboard' : `${currentOrg?.name || 'Organization'} Dashboard`}
            </h1>
          </div>
        </div>
      </section>

      {/* API Key Warning if not configured */}
      {health.value && health.value.privileged === false ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          The API key in api/.env is not the service role key, so these numbers stay empty until
          that key is replaced and the API is restarted.
        </p>
      ) : null}
      <ErrorText text={orgs.error || summary.error || activity.error || greenImpact.error} />

      {/* 4 Metric Cards */}
      {/* Strict Rule: Icon must come first, then Name in bold, then Value */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metricCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              className="card p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-sm transition"
            >
              <div className="flex items-center gap-3.5">
                {/* 1. Icon first */}
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${card.iconBg} ${card.iconColor}`}
                >
                  <Icon size={22} className={card.fillIcon ? 'fill-current' : ''} />
                </span>
                <div className="min-w-0 flex-1">
                  {/* 2. Name in bold (Capitalized) */}
                  <h3 className="text-sm font-bold text-slate-800 capitalize tracking-tight">
                    {card.name}
                  </h3>
                  {/* 3. Value */}
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                      {card.value}
                    </span>
                    <span className="flex items-center gap-0.5 text-xs font-semibold text-emerald-600">
                      <TrendingUp size={12} /> {card.trend}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Row: Ride Activity Overview + Environmental Impact side by side */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Ride Activity Overview (8 cols) */}
        <div className="card p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:col-span-8">
          <div className="flex items-center gap-2 pb-3">
            <BarChart3 size={18} className="text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">Ride Activity Overview</h2>
          </div>

          {/* Legend */}
          <div className="flex items-center gap-4 text-xs mb-2">
            <span className="flex items-center gap-1.5 font-medium text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-700" />
              Total Rides
            </span>
            <span className="flex items-center gap-1.5 font-medium text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              Completed Rides
            </span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={rideActivityData}
                margin={{ top: 12, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="totalRidesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#047857" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#047857" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="completedRidesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip content={<ActivityTooltip />} />
                <Area
                  type="monotone"
                  dataKey="totalRides"
                  name="Total Rides"
                  stroke="#047857"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#totalRidesGrad)"
                  dot={{ r: 3, fill: '#047857', stroke: '#ffffff', strokeWidth: 1.5 }}
                  activeDot={{ r: 5, fill: '#047857', stroke: '#ffffff', strokeWidth: 2 }}
                />
                <Area
                  type="monotone"
                  dataKey="completedRides"
                  name="Completed Rides"
                  stroke="#10b981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#completedRidesGrad)"
                  dot={{ r: 2.5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 1.5 }}
                  activeDot={{ r: 4.5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Environmental Impact (4 cols) */}
        <div className="card p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between lg:col-span-4">
          <div className="flex items-center gap-2 pb-3">
            <Leaf size={18} className="text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">Environmental Impact</h2>
          </div>

          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 shadow-2xs">
              <Leaf size={32} className="fill-emerald-500 text-emerald-600" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-800 capitalize">CO₂ Saved</h3>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-bold tracking-tight text-slate-900">
                  {co2SavedKg.toFixed(1)} kg
                </span>
                <span className="text-xs font-semibold text-emerald-600">↑ 12%</span>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center">
            <div className="flex flex-col items-center">
              <Fuel size={17} className="text-emerald-600" />
              <p className="mt-1 text-sm font-bold text-slate-900 leading-tight">{fuelSavedLitres} L</p>
              <p className="text-[10px] font-bold text-slate-500">Fuel Saved</p>
            </div>
            <div className="flex flex-col items-center">
              <TreePine size={17} className="text-emerald-600" />
              <p className="mt-1 text-sm font-bold text-slate-900 leading-tight">{treesEquivalent} trees</p>
              <p className="text-[10px] font-bold text-slate-500">Equivalent</p>
            </div>
            <div className="flex flex-col items-center">
              <Zap size={17} className="text-amber-500" />
              <p className="mt-1 text-sm font-bold text-slate-900 leading-tight">{energySavedKwh} kWh</p>
              <p className="text-[10px] font-bold text-slate-500">Energy Saved</p>
            </div>
          </div>
        </div>
      </div>

      {/* Map — full width, scoped to org when !platform */}
      <div className="card p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2 pb-3">
          <MapPin size={18} className="text-emerald-600" />
          <h2 className="text-sm font-bold text-slate-900">
            {platform ? 'Platform Map' : `${currentOrg?.name || 'Organization'} Map`}
          </h2>
        </div>
        <PlatformLiveMap orgId={platform ? undefined : orgId} />
      </div>

      {/* Bottom Row: Recent Rides + Top Routes + Quick Actions */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Recent Rides (5 cols) */}
        <div className="card p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-start lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Car size={18} className="text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Recent Rides</h2>
            </div>
            <Link
              to={`${scopeBase}/rides`}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition"
            >
              View All →
            </Link>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2.5">Ride</th>
                  <th className="py-2.5">From → To</th>
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {recentRides.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-xs text-slate-400">
                      No recent rides recorded for this organization yet.
                    </td>
                  </tr>
                ) : recentRides.map((ride) => (
                  <tr key={ride.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                        <Car size={14} />
                      </span>
                    </td>
                    <td className="py-2.5 font-semibold text-slate-800">{ride.route}</td>
                    <td className="py-2.5">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${ride.badgeColor}`}
                      >
                        {ride.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-slate-500">{ride.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Column 2: Top Routes (4 cols) */}
        <div className="card p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-start lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Route size={18} className="text-emerald-600" />
              <h2 className="text-sm font-bold text-slate-900">Top Routes</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate(`${scopeBase}/rides`)}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition cursor-pointer"
            >
              View Details →
            </button>
          </div>

          <div className="mt-3 space-y-3">
            {topRoutes.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No top routes recorded for this organization yet.
              </p>
            ) : topRoutes.map((route) => (
              <div key={route.rank} className="flex items-center gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                  {route.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800 mb-1">
                    <span className="truncate">{route.route}</span>
                    <span className="text-slate-600 ml-2">{route.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${route.percent}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Column 3: Quick Actions (3 cols) */}
        <div className="card p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-start lg:col-span-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Zap size={18} className="text-amber-500" />
            <h2 className="text-sm font-bold text-slate-900">Quick Actions</h2>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {/* Action 1: Manage Users */}
            <button
              type="button"
              onClick={() => navigate(`${scopeBase}/users`)}
              className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-xl bg-emerald-50 text-emerald-800 hover:bg-emerald-100/80 border border-emerald-100 transition shadow-2xs cursor-pointer group"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 group-hover:scale-105 transition">
                <Users size={18} />
              </span>
              <span className="text-xs font-bold text-slate-800">Manage Users</span>
            </button>

            {/* Action 2: View Analytics */}
            <button
              type="button"
              onClick={() => navigate(`${scopeBase}/leaderboard`)}
              className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-xl bg-blue-50 text-blue-800 hover:bg-blue-100/80 border border-blue-100 transition shadow-2xs cursor-pointer group"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700 group-hover:scale-105 transition">
                <BarChart3 size={18} />
              </span>
              <span className="text-xs font-bold text-slate-800">View Analytics</span>
            </button>

            {/* Action 3: Check Reports */}
            <button
              type="button"
              onClick={() => navigate(`${scopeBase}/reports`)}
              className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-xl bg-purple-50 text-purple-800 hover:bg-purple-100/80 border border-purple-100 transition shadow-2xs cursor-pointer group"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-100 text-purple-700 group-hover:scale-105 transition">
                <ClipboardList size={18} />
              </span>
              <span className="text-xs font-bold text-slate-800">Check Reports</span>
            </button>

            {/* Action 4: View pothole detections */}
            <button
              type="button"
              onClick={() => navigate(`${scopeBase}/potholes`)}
              className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-xl bg-red-50 text-red-800 hover:bg-red-100/80 border border-red-100 transition shadow-2xs cursor-pointer group"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-100 text-red-700 group-hover:scale-105 transition">
                <AlertTriangle size={18} />
              </span>
              <span className="text-xs font-bold text-slate-800">Pothole Reports</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PotholesPage() {
  const { platform, orgId } = useScope();
  const [searchTerm, setSearchTerm] = useState('');
  const reports = DEMO_POTHOLE_DETECTIONS.filter(
    (report) => platform || report.organization_id === orgId,
  );
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredReports = reports.filter((report) =>
    [report.location, report.driver, report.organization].some((value) =>
      value.toLowerCase().includes(normalizedSearch),
    ),
  );
  const openCount = reports.filter((report) => report.status === 'Open').length;
  const highSeverityCount = reports.filter((report) => report.severity === 'High').length;

  return (
    <Page
      title="Pothole Reports"
      subtitle={`${reports.length} driver-detected locations${platform ? ' across all organizations' : ''}. Mock data for dashboard preview.`}
    >
      <section className="card mb-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Pothole locations map</h2>
            <p className="mt-1 text-xs text-slate-500">Select a marker to see report details.</p>
          </div>
          <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
            {filteredReports.length} locations
          </span>
        </div>
        <PotholeMap locations={filteredReports} />
      </section>

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <div className="card rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-sm font-medium text-slate-500">Reported locations</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{reports.length}</p>
        </div>
        <div className="card rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-sm font-medium text-slate-500">Open reports</p>
          <p className="mt-2 text-2xl font-bold text-amber-600">{openCount}</p>
        </div>
        <div className="card rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <p className="text-sm font-medium text-slate-500">High severity</p>
          <p className="mt-2 text-2xl font-bold text-red-600">{highSeverityCount}</p>
        </div>
      </div>

      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search locations, drivers, organizations..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </div>
        <span className="shrink-0 text-sm text-slate-500">
          {filteredReports.length} of {reports.length} locations
        </span>
      </div>

      <div className="card overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Location</th>
                {platform && <th className="px-5 py-3.5">Organization</th>}
                <th className="px-5 py-3.5">Reported by</th>
                <th className="px-5 py-3.5">Severity</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Detected</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReports.map((report) => (
                <tr key={report.id} className="transition-colors hover:bg-slate-50/60">
                  <td className="px-5 py-4 font-medium text-slate-900">{report.location}</td>
                  {platform && <td className="px-5 py-4 text-slate-600">{report.organization}</td>}
                  <td className="px-5 py-4 text-slate-600">{report.driver}</td>
                  <td className="px-5 py-4">
                    <StatusBadge status={report.severity} />
                  </td>
                  <td className="px-5 py-4">
                    <StatusBadge status={report.status} />
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                    {new Date(report.detected_at).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </td>
                </tr>
              ))}
              {filteredReports.length === 0 && (
                <tr>
                  <td
                    colSpan={platform ? 6 : 5}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    No pothole reports match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Page>
  );
}

export function ProfilePage() {
  const admin = useAdmin();
  const { orgId } = useParams();
  const [logoUrl, setLogoUrl] = useState('');
  const [logoMessage, setLogoMessage] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [savingLogo, setSavingLogo] = useState(false);

  const currentOrg = orgId ? DEMO_ORGANIZATIONS.find((item) => item.id === orgId) : null;

  useEffect(() => {
    if (!orgId) return;
    apiJson<{ logoUrl?: string | null }>(`/api/organizations/${orgId}`)
      .then((organization) => setLogoUrl(organization.logoUrl || ''))
      .catch(() => setLogoUrl(''));
  }, [orgId]);

  async function saveLogo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orgId) return;
    setSavingLogo(true);
    setLogoMessage(null);
    setLogoError(null);
    try {
      await apiJson(`/api/organizations/${orgId}`, {
        method: 'PUT',
        body: JSON.stringify({ logo_url: logoUrl.trim() || null }),
      });
      setLogoMessage('Organization logo updated.');
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Could not update the organization logo.');
    } finally {
      setSavingLogo(false);
    }
  }

  return (
    <Page title="Profile" subtitle="Manage your GreenCommute administrator account.">
      <div className="card max-w-2xl p-6">
        <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-700">
            {(admin?.name || 'Admin')
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </span>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{admin?.name || 'Admin'}</h2>
            <p className="mt-1 text-sm text-slate-500">{admin?.email || 'No email available'}</p>
          </div>
        </div>
        <dl className="grid gap-4 pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Role</dt>
            <dd className="mt-1 text-sm font-medium capitalize text-slate-800">
              {orgId ? 'Organization Admin' : admin?.role || 'Admin'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Workspace access</dt>
            <dd className="mt-1 text-sm font-medium text-slate-800">
              {currentOrg?.name || orgId || 'GreenCommute platform'}
            </dd>
          </div>
        </dl>
        {orgId ? (
          <form onSubmit={(event) => void saveLogo(event)} className="mt-6 border-t border-slate-100 pt-5">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Organization logo URL</span>
              <input
                className="inp"
                type="url"
                value={logoUrl}
                onChange={(event) => setLogoUrl(event.target.value)}
                placeholder="https://..."
              />
            </label>
            {logoMessage ? <p className="mt-3 text-sm text-brand-700">{logoMessage}</p> : null}
            {logoError ? <p className="mt-3 text-sm text-red-700">{logoError}</p> : null}
            <button className="btn btn-p mt-3" type="submit" disabled={savingLogo}>
              {savingLogo ? 'Saving...' : 'Save organization logo'}
            </button>
          </form>
        ) : null}
      </div>
    </Page>
  );
}

export function OrganizationsPage() {
  const { rows, error, reload } = useRows<Org>('/api/organizations');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  async function setStatus(org: Org, status: string) {
    await apiJson(`/api/organizations/${org.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    reload();
  }

  const rawRows = rows.length > 0 ? rows : UI_ORGANIZATIONS;
  const filteredRows = rawRows.filter((org) => {
    const matchesSearch =
      org.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (org.location || org.transport_hub || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      statusFilter === 'All' || org.status.toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesStatus;
  });

  const totalOrgs = rawRows.length;
  const activeOrgs = rawRows.filter((r) => r.status.toLowerCase() === 'active').length;
  const pendingOrgs = rawRows.filter((r) =>
    ['pending', 'inactive'].includes(r.status.toLowerCase()),
  ).length;

  return (
    <Page
      title="Organizations"
      subtitle="Manage and monitor all registered organizations on GreenCommute."
      actions={<CreateOrganizationModal triggerLabel="Add Organization" onCreated={() => reload()} />}
    >
      <ErrorText text={error} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card flex items-center p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Users size={22} />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-800">Total Organizations</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">{totalOrgs}</span>
                <span className="text-xs font-semibold text-emerald-600">↑ 8%</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card flex items-center p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <UserCheck size={22} />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-800">Active Organizations</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">{activeOrgs}</span>
                <span className="text-xs font-semibold text-emerald-600">↑ 5%</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card flex items-center p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Clock size={22} />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-800">Inactive / Pending</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">{pendingOrgs}</span>
                <span className="text-xs font-medium text-slate-400">→ 0%</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search organizations..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setFilterOpen(!filterOpen)}
            className="flex items-center gap-2 h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 transition hover:bg-slate-50 shadow-xs"
          >
            <SlidersHorizontal size={15} className="text-slate-500" />
            Filter
          </button>
          {filterOpen && (
            <div className="absolute right-0 top-12 z-30 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
              {['All', 'Active', 'Pending', 'Inactive'].map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                    statusFilter === status
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                  onClick={() => {
                    setStatusFilter(status);
                    setFilterOpen(false);
                  }}
                >
                  {status}
                  {statusFilter === status && <Check size={14} />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">
                  <span className="flex items-center gap-1.5">
                    Organization <ArrowUpDown size={12} className="text-slate-400" />
                  </span>
                </th>
                <th className="px-5 py-3.5">Members</th>
                <th className="px-5 py-3.5">Rides</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((org) => (
                <tr key={org.id} className="transition-colors hover:bg-slate-50/60">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 font-bold text-sm shadow-xs">
                        {org.logoUrl ? (
                          <img src={org.logoUrl} alt="" className="h-full w-full rounded-2xl object-contain p-1" />
                        ) : (
                          org.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900 leading-tight">{org.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{org.location || org.transport_hub || 'MIET Jammu'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 font-medium text-slate-700">{org.users ?? 0}</td>
                  <td className="px-5 py-4 font-medium text-slate-700">{org.rides ?? org.activeRides ?? 0}</td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        org.status.toLowerCase() === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                          : org.status.toLowerCase() === 'pending'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200/60'
                            : 'bg-rose-50 text-rose-700 border border-rose-200/60'
                      }`}
                    >
                      {org.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right relative">
                    <button
                      type="button"
                      onClick={() => setActiveMenuId(activeMenuId === org.id ? null : org.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                    >
                      <MoreVertical size={16} />
                    </button>
                    {activeMenuId === org.id && (
                      <div className="absolute right-5 top-12 z-20 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg text-left">
                        <Link
                          to={`/org/${org.id}`}
                          className="block w-full rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Open Dashboard
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            void setStatus(org, org.status.toLowerCase() === 'active' ? 'inactive' : 'active');
                            setActiveMenuId(null);
                          }}
                          className="block w-full rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Toggle Active/Inactive
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <p>Showing {filteredRows.length} organizations</p>
          <div className="flex items-center gap-1">
            <button type="button" className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-500 disabled:opacity-40">
              &lt;
            </button>
            <button type="button" className="h-7 w-7 rounded-lg border border-emerald-500 bg-emerald-50 text-emerald-700 font-semibold flex items-center justify-center">
              1
            </button>
            <button type="button" className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-600">
              2
            </button>
            <button type="button" className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-600">
              3
            </button>
            <span className="px-1 text-slate-400">...</span>
            <button type="button" className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-600">
              &gt;
            </button>
          </div>
        </div>
      </div>
    </Page>
  );
}

export function MembersPage() {
  const { platform, orgId, query } = useScope();
  const members = useRows<Member>(`/api/profiles${query}`);
  const [formError, setFormError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('All Roles');
  const [orgFilter, setOrgFilter] = useState('All Organizations');
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  useEffect(() => {
    setOrgFilter('All Organizations');
  }, [orgId]);

  async function setStatus(member: Member, account_status: string) {
    await apiJson(`/api/profiles/${member.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ account_status }),
    });
    members.reload();
  }

  const currentOrg = !platform ? DEMO_ORGANIZATIONS.find((item) => item.id === orgId) : null;
  const fallbackMembers = orgId
    ? UI_MEMBERS.filter((m) => m.organization_id === orgId)
    : UI_MEMBERS;
  const rawMembers = (members.error || members.loading ? fallbackMembers : members.rows).filter(
    (m) => platform || m.organization_id === orgId,
  );
  const filteredMembers = rawMembers.filter((m) => {
    const matchesSearch =
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (platform && (m.org || '').toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesRole =
      roleFilter === 'All Roles' || m.role.toLowerCase() === roleFilter.toLowerCase();
    const matchesOrg =
      !platform || orgFilter === 'All Organizations' || (m.org || '').toLowerCase() === orgFilter.toLowerCase();
    return matchesSearch && matchesRole && matchesOrg;
  });

  const availableOrgs = platform
    ? Array.from(new Set(rawMembers.map((m) => m.org).filter(Boolean)))
    : [];

  return (
    <Page
      title={platform ? 'All Members' : 'Members'}
      subtitle={
        platform
          ? 'Manage and view all platform members.'
          : `Manage and view members of ${currentOrg?.name || 'your organization'}.`
      }
      actions={
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
            onClick={() => {
              downloadCsv(`/api/export/profiles${query}`, 'members.csv').catch((err: unknown) => {
                setFormError(err instanceof Error ? err.message : 'Could not download the file.');
              });
            }}
          >
            <Download size={15} className="text-slate-500" />
            Export
          </button>
          <InviteMemberModal triggerLabel="Invite Member" onInvited={() => members.reload()} />
          {!platform && orgId ? (
            <BulkInviteMemberModal organizationId={orgId} onCompleted={() => members.reload()} />
          ) : null}
        </div>
      }
    >
      <ErrorText text={members.error || formError} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search members..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 shadow-xs"
          />
        </div>

        <div className="relative">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 pr-8 text-sm font-medium text-slate-700 shadow-xs outline-none transition focus:border-emerald-500"
          >
            <option value="All Roles">All Roles</option>
            <option value="Member">Member</option>
            <option value="Driver">Driver</option>
            <option value="Rider">Rider</option>
            <option value="Admin">Admin</option>
          </select>
        </div>

        {platform ? (
          <div className="relative">
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 pr-8 text-sm font-medium text-slate-700 shadow-xs outline-none transition focus:border-emerald-500"
            >
              <option value="All Organizations">All Organizations</option>
              {availableOrgs.map((org) => (
                <option key={org} value={org}>
                  {org}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      <div className="card overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">
                  <span className="flex items-center gap-1.5">
                    Name <ArrowUpDown size={12} className="text-slate-400" />
                  </span>
                </th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Organization</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-slate-400">
                    No members found for this view.
                  </td>
                </tr>
              ) : filteredMembers.map((member) => (
                <tr key={member.id} className="transition-colors hover:bg-slate-50/60">
                  <td className="px-5 py-4 font-medium">
                    <div className="flex items-center gap-3">
                      <PersonAvatar name={member.name} size="sm" />
                      <span className="font-semibold text-slate-900">{member.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-slate-600">{member.email || '—'}</td>
                  <td className="px-5 py-4">
                    <span className="font-medium text-slate-700">{member.role}</span>
                  </td>
                  <td className="px-5 py-4 text-slate-700">{member.org || '—'}</td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        member.status.toLowerCase() === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                          : 'bg-rose-50 text-rose-700 border border-rose-200/60'
                      }`}
                    >
                      {member.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right relative">
                    <button
                      type="button"
                      onClick={() => setActiveMenuId(activeMenuId === member.id ? null : member.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                    >
                      <MoreHorizontal size={16} />
                    </button>
                    {activeMenuId === member.id && (
                      <div className="absolute right-5 top-12 z-20 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg text-left">
                        <button
                          type="button"
                          onClick={() => {
                            void setStatus(
                              member,
                              member.status.toLowerCase() === 'active' ? 'inactive' : 'active',
                            );
                            setActiveMenuId(null);
                          }}
                          className="block w-full rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Toggle Active/Inactive
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMenuId(null);
                          }}
                          className="block w-full rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          View Activity
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <p>Showing {filteredMembers.length} members</p>
          <div className="flex items-center gap-1">
            <button type="button" className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-500">
              &lt;
            </button>
            <button type="button" className="h-7 w-7 rounded-lg border border-emerald-500 bg-emerald-50 text-emerald-700 font-semibold flex items-center justify-center">
              1
            </button>
            <button type="button" className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-600">
              2
            </button>
            <button type="button" className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-600">
              3
            </button>
            <span className="px-1 text-slate-400">...</span>
            <button type="button" className="h-7 w-7 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-600">
              &gt;
            </button>
          </div>
        </div>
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
  const { platform, orgId, query } = useScope();
  const { rows, error, loading, reload } =
    useRows<Ride>(`/api/rides${query}`);
  const [activeTab, setActiveTab] = useState<'All Rides' | 'Upcoming' | 'In Progress' | 'Completed'>('All Rides');
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [addRideOpen, setAddRideOpen] = useState(false);
  const [rideFormError, setRideFormError] = useState<string | null>(null);
  const [savingRide, setSavingRide] = useState(false);

  const currentOrg = !platform ? DEMO_ORGANIZATIONS.find((item) => item.id === orgId) : null;
  const fallbackRides = platform
    ? DEMO_RIDES
    : DEMO_RIDES.filter((r) => r.organization_id === orgId);
  const rawRows = (error || loading ? fallbackRides : rows).filter(
    (r) => platform || r.organization_id === orgId,
  );

  const filteredRows = rawRows.filter((ride) => {
    if (activeTab === 'All Rides') return true;
    if (activeTab === 'Upcoming') {
      return ['upcoming', 'scheduled', 'active'].includes(ride.status.toLowerCase());
    }
    if (activeTab === 'In Progress') {
      return ride.status.toLowerCase().includes('progress');
    }
    if (activeTab === 'Completed') {
      return ride.status.toLowerCase() === 'completed';
    }
    return true;
  });

  async function submitRide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSavingRide(true);
    setRideFormError(null);
    try {
      const targetOrgId = platform
        ? String(form.get('organization_id') || DEMO_ORGANIZATIONS[0]?.id || 'org-miet')
        : orgId;
      await apiJson('/api/rides', {
        method: 'POST',
        body: JSON.stringify({
          organization_id: targetOrgId,
          start: String(form.get('start') || '').trim(),
          dest: String(form.get('dest') || '').trim(),
          driver: String(form.get('driver') || '').trim(),
          date: String(form.get('date') || ''),
          time: String(form.get('time') || ''),
          seats: Number(form.get('seats') || 4),
        }),
      });
      setAddRideOpen(false);
      reload();
    } catch (err) {
      setRideFormError(err instanceof Error ? err.message : 'Could not publish ride.');
    } finally {
      setSavingRide(false);
    }
  }

  return (
    <Page
      title="Rides"
      subtitle={
        platform
          ? 'Monitor and manage all ride listings across organizations.'
          : `Monitor and manage ride listings for ${currentOrg?.name || 'your organization'}.`
      }
      actions={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setFilterOpen(!filterOpen)}
            className="flex items-center gap-2 h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <SlidersHorizontal size={15} className="text-slate-500" />
            Filter
          </button>
          <button
            type="button"
            onClick={() => {
              setRideFormError(null);
              setAddRideOpen(true);
            }}
            className="flex items-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-600 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-700"
          >
            <Plus size={16} />
            Add Ride
          </button>
        </div>
      }
    >
      <ErrorText text={error} />

      <div className="mb-4 flex border-b border-slate-200">
        {(['All Rides', 'Upcoming', 'In Progress', 'Completed'] as const).map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`relative pb-3 px-4 text-sm font-medium transition-colors ${
                isActive
                  ? 'text-emerald-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {tab}
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-600 rounded-t-full" />
              )}
            </button>
          );
        })}
      </div>

      <div className="card overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">
                  <span className="flex items-center gap-1.5">
                    Route <ArrowUpDown size={12} className="text-slate-400" />
                  </span>
                </th>
                <th className="px-5 py-3.5">Driver</th>
                {platform ? <th className="px-5 py-3.5">Organization</th> : null}
                <th className="px-5 py-3.5">Seats</th>
                <th className="px-5 py-3.5">Date & Time</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={platform ? 7 : 6} className="px-5 py-8 text-center text-xs text-slate-400">
                    No rides found for this view.
                  </td>
                </tr>
              ) : filteredRows.map((ride) => (
                <tr key={ride.id} className="transition-colors hover:bg-slate-50/60">
                  <td className="px-5 py-4 font-semibold text-slate-900">
                    {ride.start} → {ride.dest}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2.5">
                      <PersonAvatar name={ride.driver} size="sm" />
                      <span className="font-medium text-slate-800">{ride.driver}</span>
                    </div>
                  </td>
                  {platform ? <td className="px-5 py-4 text-slate-600">{ride.org}</td> : null}
                  <td className="px-5 py-4 text-slate-600">
                    <span className="font-medium text-slate-800">{ride.booked}</span>/{ride.seats}
                  </td>
                  <td className="px-5 py-4 text-slate-600">
                    {ride.date}, {ride.time}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        ride.status.toLowerCase() === 'completed'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                          : ride.status.toLowerCase().includes('progress')
                            ? 'bg-blue-50 text-blue-700 border border-blue-200/60'
                            : 'bg-amber-50 text-amber-700 border border-amber-200/60'
                      }`}
                    >
                      {ride.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right relative">
                    <button
                      type="button"
                      onClick={() => setActiveMenuId(activeMenuId === ride.id ? null : ride.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                    >
                      <MoreVertical size={16} />
                    </button>
                    {activeMenuId === ride.id && (
                      <div className="absolute right-5 top-12 z-20 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg text-left">
                        <button
                          type="button"
                          onClick={() => setActiveMenuId(null)}
                          className="block w-full rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          View Ride Details
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveMenuId(null)}
                          className="block w-full rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          Cancel Ride
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {addRideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md p-6 bg-white rounded-2xl shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Add New Ride</h3>
            <p className="mt-1 text-xs text-slate-500">
              {currentOrg
                ? `Create a scheduled ride route for ${currentOrg.name}.`
                : 'Create a scheduled ride route for campus members.'}
            </p>
            <ErrorText text={rideFormError} />
            <form onSubmit={(e) => void submitRide(e)} className="mt-4 space-y-3">
              {platform ? (
                <select name="organization_id" className="inp" defaultValue={DEMO_ORGANIZATIONS[0]?.id}>
                  {DEMO_ORGANIZATIONS.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              ) : null}
              <input name="start" required placeholder="Origin (e.g. Jammu City)" className="inp" />
              <input name="dest" required placeholder={`Destination (e.g. ${currentOrg?.name || 'MIET Campus'})`} className="inp" />
              <input name="driver" required placeholder="Driver name" className="inp" />
              <div className="grid grid-cols-2 gap-3">
                <input name="date" type="date" required className="inp" defaultValue={new Date().toISOString().split('T')[0]} />
                <input name="time" type="time" required className="inp" defaultValue="09:00" />
              </div>
              <input name="seats" type="number" min="1" max="8" defaultValue="4" placeholder="Available seats" className="inp" />
              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setAddRideOpen(false)}
                  className="btn rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRide}
                  className="btn btn-p rounded-xl bg-emerald-600 hover:bg-emerald-700"
                >
                  {savingRide ? 'Publishing…' : 'Publish Ride'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Page>
  );
}

export function BookingsPage() {
  const { platform, orgId, query } = useScope();
  const { rows, error, loading } =
    useRows<Booking>(`/api/bookings${query}`);
  const [exportError, setExportError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'All Bookings' | 'Upcoming' | 'Completed' | 'Cancelled'>('All Bookings');
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  const currentOrg = !platform ? DEMO_ORGANIZATIONS.find((item) => item.id === orgId) : null;
  const fallbackBookings = platform
    ? DEMO_BOOKINGS
    : DEMO_BOOKINGS.filter((b) => b.organization_id === orgId);
  const rawRows = (error || loading ? fallbackBookings : rows).filter(
    (b) => platform || b.organization_id === orgId,
  );

  const filteredRows = rawRows.filter((b) => {
    if (activeTab === 'All Bookings') return true;
    if (activeTab === 'Upcoming') {
      return ['confirmed', 'accepted', 'pending', 'upcoming'].includes(b.status.toLowerCase());
    }
    if (activeTab === 'Completed') {
      return b.status.toLowerCase() === 'completed';
    }
    if (activeTab === 'Cancelled') {
      return b.status.toLowerCase() === 'cancelled';
    }
    return true;
  });

  return (
    <Page
      title="Booking"
      subtitle={
        platform
          ? 'Manage ride bookings and reservations across all organizations.'
          : `Manage ride bookings and reservations for ${currentOrg?.name || 'your organization'}.`
      }
      actions={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setFilterOpen(!filterOpen)}
            className="flex items-center gap-2 h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <SlidersHorizontal size={15} className="text-slate-500" />
            Filter
          </button>
          <button
            type="button"
            onClick={() => {
              downloadCsv(`/api/export/bookings${query}`, 'bookings.csv').catch((err: unknown) => {
                setExportError(err instanceof Error ? err.message : 'Could not download the file.');
              });
            }}
            className="flex items-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-600 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-700"
          >
            <Download size={15} />
            Export
          </button>
        </div>
      }
    >
      <ErrorText text={exportError || error} />

      <div className="mb-4 flex border-b border-slate-200">
        {(['All Bookings', 'Upcoming', 'Completed', 'Cancelled'] as const).map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`relative pb-3 px-4 text-sm font-medium transition-colors ${
                isActive
                  ? 'text-emerald-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {tab}
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-600 rounded-t-full" />
              )}
            </button>
          );
        })}
      </div>

      <div className="card overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Ride</th>
                <th className="px-5 py-3.5">User</th>
                {platform ? <th className="px-5 py-3.5">Organization</th> : null}
                <th className="px-5 py-3.5">Seats</th>
                <th className="px-5 py-3.5">Booked On</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={platform ? 7 : 6} className="px-5 py-8 text-center text-xs text-slate-400">
                    No bookings found for this view.
                  </td>
                </tr>
              ) : filteredRows.map((booking, idx) => (
                <tr key={booking.id || idx} className="transition-colors hover:bg-slate-50/60">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                        <Car size={16} />
                      </span>
                      <span className="font-semibold text-slate-900">{booking.ride}</span>
                    </div>
                  </td>
                  <td className="px-5 py-4 font-medium">
                    <div className="flex items-center gap-2.5">
                      <PersonAvatar name={booking.passenger} size="sm" />
                      <span className="text-slate-800">{booking.passenger}</span>
                    </div>
                  </td>
                  {platform ? <td className="px-5 py-4 text-slate-600">{booking.org}</td> : null}
                  <td className="px-5 py-4 text-slate-600 font-medium">
                    {booking.seats ?? 1}
                  </td>
                  <td className="px-5 py-4 text-slate-600">
                    {booking.date || '—'}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        booking.status.toLowerCase() === 'confirmed' || booking.status.toLowerCase() === 'accepted'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                          : booking.status.toLowerCase() === 'cancelled'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200/60'
                            : 'bg-amber-50 text-amber-700 border border-amber-200/60'
                      }`}
                    >
                      {booking.status === 'Accepted' ? 'Confirmed' : booking.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right relative">
                    <button
                      type="button"
                      onClick={() => setActiveMenuId(activeMenuId === booking.id ? null : booking.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                    >
                      <MoreHorizontal size={16} />
                    </button>
                    {activeMenuId === booking.id && (
                      <div className="absolute right-5 top-12 z-20 w-40 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg text-left">
                        <button
                          type="button"
                          onClick={() => setActiveMenuId(null)}
                          className="block w-full rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          View Reservation
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveMenuId(null)}
                          className="block w-full rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          Cancel Booking
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
  organization_id?: string;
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
  const { platform, orgId, query } = useScope();
  const { rows, error, loading, reload } =
    useRows<Report>(`/api/reports${query}`);
  const summary = useOne<Summary>(`/api/summary${query}`);
  const greenImpact = useOne<GreenImpact>(`/api/green-impact${query}`);
  const activity = useOne<Analytics>(`/api/analytics${query}`);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState('Last 30 Days');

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

  const currentOrg = !platform ? DEMO_ORGANIZATIONS.find((item) => item.id === orgId) : null;
  const fallbackSummary = getScopedSummaryFallback(platform, orgId);
  const totalRides = summary.value?.rides ?? fallbackSummary.rides;
  const activeRidesCount = summary.value?.activeRides ?? fallbackSummary.activeRides;
  const completedBookingsCount = summary.value?.bookings ?? fallbackSummary.bookings;

  const fallbackImpact = getScopedImpactFallback(platform, orgId);
  const impactSummary = greenImpact.value?.summary as
    | (GreenImpact['summary'] & { treesEquivalent?: number; energySavedKwh?: number })
    | undefined;
  const co2SavedKg = impactSummary?.netAvoidedCo2eKg ?? fallbackImpact.netAvoidedCo2eKg;
  const fuelSavedLitres = impactSummary?.netFuelSavedLitres ?? fallbackImpact.netFuelSavedLitres;
  const treesEquivalent = impactSummary?.treesEquivalent ?? fallbackImpact.treesEquivalent;

  const rawSeries =
    activity.value?.series && activity.value.series.length > 0
      ? activity.value.series
      : getScopedAnalyticsFallback(platform, orgId);
  const environmentalBars = rawSeries.map((day) => ({
    day: new Date(`${day.d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    val: Number((day.bookings * 2.4).toFixed(1)),
  }));

  const rideTotalForShare = activeRidesCount + completedBookingsCount;
  const sharedPct = rideTotalForShare > 0 ? Math.round((completedBookingsCount / rideTotalForShare) * 100) : 0;
  const soloPct = rideTotalForShare > 0 ? 100 - sharedPct : 0;
  const rideTypesData = [
    { name: 'Shared', value: sharedPct, color: '#10b981' },
    { name: 'Solo', value: soloPct, color: '#06b6d4' },
  ];

  const scopedReports = (error || loading
    ? DEMO_REPORTS.filter((r) => platform || r.organization_id === orgId)
    : rows
  ).filter((r) => platform || r.organization_id === orgId);

  return (
    <Page
      title="Reports"
      subtitle={
        platform
          ? 'Insights and analytics across all GreenCommute organizations.'
          : `Insights and analytics for ${currentOrg?.name || 'your organization'}.`
      }
      actions={
        <div>
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 pr-8 text-sm font-medium text-slate-700 shadow-xs outline-none transition focus:border-emerald-500"
          >
            <option value="Last 7 Days">Last 7 Days</option>
            <option value="Last 30 Days">Last 30 Days</option>
            <option value="Last 90 Days">Last 90 Days</option>
            <option value="Year to Date">Year to Date</option>
          </select>
        </div>
      }
    >
      {notice ? <Banner text={notice} /> : null}
      <ErrorText text={formError || error} />

      {/* 3 Metric Cards matching design: Icon -> Name in bold -> Value */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card flex items-center p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Car size={22} />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-800">Total Rides</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                  {totalRides.toLocaleString('en-IN')}
                </span>
                <span className="text-xs font-semibold text-emerald-600">↑ 12%</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card flex items-center p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Leaf size={22} />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-800">CO₂ Saved</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                  {co2SavedKg.toFixed(1)} kg
                </span>
                <span className="text-xs font-semibold text-emerald-600">↑ 18%</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card flex items-center p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Fuel size={22} />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-800">Fuel Saved</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900 leading-none">
                  {fuelSavedLitres} L
                </span>
                <span className="text-xs font-semibold text-emerald-600">↑ 15%</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2 Main Visual Analytics Cards */}
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        {/* Environmental Impact (2 cols) */}
        <div className="card p-6 bg-white rounded-2xl border border-slate-200/80 shadow-xs lg:col-span-2">
          <div className="mb-4">
            <h3 className="font-bold text-slate-900 text-base">Environmental Impact (CO₂ kg avoided)</h3>
            <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 w-fit px-2.5 py-1 rounded-lg">
              <Leaf size={14} className="text-emerald-600" />
              <span>Equivalent to planting {treesEquivalent} trees</span>
            </div>
          </div>
          <div className="h-52 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={environmentalBars} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
                <Bar dataKey="val" name="CO₂ avoided (kg)" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Ride Types (1 col) */}
        <div className="card p-6 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Ride Types</h3>
          </div>
          <div className="relative my-auto flex items-center justify-center h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={rideTypesData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {rideTypesData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-6 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-600">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <span>Shared {sharedPct}%</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-500" />
              <span>Solo {soloPct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Incident & Moderation Reports Table */}
      <div className="card overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="border-b border-slate-100 bg-slate-50/50 px-5 py-3.5">
          <h4 className="font-semibold text-slate-800 text-sm">Campus Incident & Moderation Reports</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/30 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Reporter</th>
                <th className="px-5 py-3.5">Target</th>
                {platform ? <th className="px-5 py-3.5">Organization</th> : null}
                <th className="px-5 py-3.5">Reason</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scopedReports.length === 0 ? (
                <tr>
                  <td colSpan={platform ? 5 : 4} className="px-5 py-6 text-center text-xs text-slate-400">
                    No active incident reports logged for this period.
                  </td>
                </tr>
              ) : (
                scopedReports.map((report) => (
                  <tr key={report.id} className="transition-colors hover:bg-slate-50/60">
                    <td className="px-5 py-4 font-medium text-slate-800">{report.reporter}</td>
                    <td className="px-5 py-4 text-slate-700">{report.target}</td>
                    {platform ? <td className="px-5 py-4 text-slate-600">{report.org}</td> : null}
                    <td className="px-5 py-4 text-slate-600">{report.description || report.type}</td>
                    <td className="px-5 py-4">
                      <select
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none transition focus:border-emerald-500"
                        value={report.status}
                        onChange={(event) => void decide(report.id, event.target.value)}
                      >
                        <option value="open">Open</option>
                        <option value="dismissed">Dismissed</option>
                        <option value="actioned">Actioned</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
