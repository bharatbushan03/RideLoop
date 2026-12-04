import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Fuel, Info, Leaf, Route, Trophy, Wallet } from 'lucide-react';

import { apiJson } from '../lib/api';
import {
  COMMUTER_LEADERBOARD_METRICS,
  DEMO_MEMBERS,
  DEMO_ORGANIZATIONS,
  ORGANIZATION_LEADERBOARD_METRICS,
} from '../lib/demo-data';

type SortKey = 'fuel' | 'co2' | 'cost' | 'rides' | 'rating';

type BoardRow = {
  rank: number;
  id: string;
  name: string;
  avatarUrl?: string | null;
  organizationName?: string;
  ridesOffered: number;
  ridesCompleted: number;
  ratingAvg: number | null;
  ratingCount: number;
  netFuelSavedLitres: number;
  netAvoidedCo2eKg: number;
  costSavedInr: number;
};

type Leaderboard = {
  scope: { type: 'platform' | 'organization'; organizationId: string | null };
  sort: SortKey;
  labels: { fuel: string; co2e: string; cost: string; rides: string; rating: string };
  assumptions: string;
  summary: {
    ridesOffered: number;
    ridesCompleted: number;
    netFuelSavedLitres: number;
    netAvoidedCo2eKg: number;
    costSavedInr: number;
  };
  organizations: BoardRow[];
  commuters: BoardRow[];
};

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'fuel', label: 'Fuel saved' },
  { key: 'co2', label: 'CO2e avoided' },
  { key: 'cost', label: 'Cost saved' },
  { key: 'rides', label: 'Rides offered' },
  { key: 'rating', label: 'Rating' },
];

function money(value: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

function ratingLabel(row: BoardRow) {
  if (row.ratingAvg == null || row.ratingCount < 1) return '0';
  return `${row.ratingAvg.toFixed(1)} (${row.ratingCount})`;
}

function isLeaderboard(value: Leaderboard): value is Leaderboard {
  return Boolean(
    value &&
      value.labels &&
      value.summary &&
      Array.isArray(value.organizations) &&
      Array.isArray(value.commuters),
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: typeof Fuel;
  tone: string;
}) {
  return (
    <div className="card flex items-start gap-3 p-4 sm:p-5">
      <span className={`rounded-lg p-2 ${tone}`} aria-hidden="true">
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">{value}</p>
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Loading leaderboard">
      {[1, 2, 3, 4].map((item) => (
        <div key={item} className="card h-24 animate-pulse bg-slate-100" />
      ))}
      <div className="card h-64 animate-pulse bg-slate-100 sm:col-span-2 lg:col-span-4" />
    </div>
  );
}

const ORG_LOGOS: Record<string, string> = {
  'greentech club': '/organizations/miet.png',
  'eco warriors': '/organizations/niet.svg',
  'greencommute community': '/organizations/jammu-university.png',
  'clean earth society': '/organizations/gcet.jpg',
  'sustainable future club': '/organizations/gmc-jammu.gif',
  'miet campus': '/organizations/miet.png',
  'miet college': '/organizations/miet.png',
  'niet jammu': '/organizations/niet.svg',
  'gcet jammu': '/organizations/gcet.jpg',
  'jammu university': '/organizations/jammu-university.png',
  'gmc jammu': '/organizations/gmc-jammu.gif',
};

// High-quality, professional headshots of Indian people aged 18 to 40 (LinkedIn-style)
const PROFESSIONAL_PEOPLE_AVATARS: Record<string, string> = {
  'aarav sharma': 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80',
  'aarav s.': 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80',
  'diya kapoor': 'https://plus.unsplash.com/premium_photo-1661630621969-6d9faac03f9f?auto=format&fit=crop&w=256&q=80',
  'rohan mehta': 'https://plus.unsplash.com/premium_photo-1691030256264-59cdf9414ed1?auto=format&fit=crop&w=256&q=80',
  'rohan m.': 'https://plus.unsplash.com/premium_photo-1691030256264-59cdf9414ed1?auto=format&fit=crop&w=256&q=80',
  'sneha patel': 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
  'sneha p.': 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
  'kabir singh': 'https://plus.unsplash.com/premium_photo-1682092603230-1ce7cf8ca451?auto=format&fit=crop&w=256&q=80',
  'kabir s.': 'https://plus.unsplash.com/premium_photo-1682092603230-1ce7cf8ca451?auto=format&fit=crop&w=256&q=80',
  'ananya sharma': 'https://plus.unsplash.com/premium_photo-1661630621969-6d9faac03f9f?auto=format&fit=crop&w=256&q=80',
  'kunal mehta': 'https://plus.unsplash.com/premium_photo-1682096592504-5bc960bea6d7?auto=format&fit=crop&w=256&q=80',
  'priya verma': 'https://plus.unsplash.com/premium_photo-1682089810582-f7b200217b67?auto=format&fit=crop&w=256&q=80',
  'rahul singh': 'https://plus.unsplash.com/premium_photo-1682430700877-d85b273bc253?auto=format&fit=crop&w=256&q=80',
  'aditya raina': 'https://plus.unsplash.com/premium_photo-1682096592504-5bc960bea6d7?auto=format&fit=crop&w=256&q=80',
  'vishal bhat': 'https://plus.unsplash.com/premium_photo-1691030256264-59cdf9414ed1?auto=format&fit=crop&w=256&q=80',
  'neha gupta': 'https://plus.unsplash.com/premium_photo-1682092016074-b136e1acb26e?auto=format&fit=crop&w=256&q=80',
  'simran kaur': 'https://plus.unsplash.com/premium_photo-1683140908202-a8741a87045a?auto=format&fit=crop&w=256&q=80',
  'rohit kumar': 'https://plus.unsplash.com/premium_photo-1682092603230-1ce7cf8ca451?auto=format&fit=crop&w=256&q=80',
  'mehak choudhary': 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
  'mehak bhat': 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
  'akash dogra': 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80',
  'nisha wani': 'https://plus.unsplash.com/premium_photo-1682089810582-f7b200217b67?auto=format&fit=crop&w=256&q=80',
  'manav sharma': 'https://plus.unsplash.com/premium_photo-1682430700877-d85b273bc253?auto=format&fit=crop&w=256&q=80',
  'dana driver': 'https://plus.unsplash.com/premium_photo-1691030256264-59cdf9414ed1?auto=format&fit=crop&w=256&q=80',
  'riley rider': 'https://plus.unsplash.com/premium_photo-1661630621969-6d9faac03f9f?auto=format&fit=crop&w=256&q=80',
  'alex both': 'https://plus.unsplash.com/premium_photo-1682092603230-1ce7cf8ca451?auto=format&fit=crop&w=256&q=80',
  'bharat lashotra': 'https://plus.unsplash.com/premium_photo-1682089787056-9ac0c78a2ac2?auto=format&fit=crop&w=256&q=80',
  'dummy rider a': 'https://plus.unsplash.com/premium_photo-1682430700877-d85b273bc253?auto=format&fit=crop&w=256&q=80',
  'dummy rider b': 'https://plus.unsplash.com/premium_photo-1682092039530-584ae1d9da7f?auto=format&fit=crop&w=256&q=80',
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

function getEntityAvatar(name: string, isOrg = false): string {
  const normalized = name.trim().toLowerCase();
  if (isOrg || ORG_LOGOS[normalized]) {
    return ORG_LOGOS[normalized] || '/organizations/miet.png';
  }
  if (PROFESSIONAL_PEOPLE_AVATARS[normalized]) {
    return PROFESSIONAL_PEOPLE_AVATARS[normalized];
  }
  const hash = Math.abs([...normalized].reduce((acc, char) => ((acc << 5) - acc + char.charCodeAt(0)) | 0, 0));
  const pool = hash % 2 === 0 ? PROFESSIONAL_AVATARS_WOMEN : PROFESSIONAL_AVATARS_MEN;
  return pool[hash % pool.length];
}

function BoardTable({ rows, showOrganization }: { rows: BoardRow[]; showOrganization: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-[850px] w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="whitespace-nowrap px-4 py-3 font-semibold">Rank</th>
            <th className="whitespace-nowrap px-4 py-3 font-semibold">Name</th>
            {showOrganization ? (
              <th className="whitespace-nowrap px-4 py-3 font-semibold">Organization</th>
            ) : null}
            <th className="whitespace-nowrap px-4 py-3 font-semibold">Rides offered</th>
            <th className="whitespace-nowrap px-4 py-3 font-semibold">Completed</th>
            <th className="whitespace-nowrap px-4 py-3 font-semibold">Rating</th>
            <th className="whitespace-nowrap px-4 py-3 font-semibold">Fuel</th>
            <th className="whitespace-nowrap px-4 py-3 font-semibold">CO2e</th>
            <th className="whitespace-nowrap px-4 py-3 font-semibold">Cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-slate-100 text-slate-600">
              <td className="px-4 py-3 font-semibold text-slate-900">{row.rank}</td>
              <td className="px-4 py-3 font-medium text-slate-900">
                <div className="flex items-center gap-2.5">
                  <img
                    src={row.avatarUrl || getEntityAvatar(row.name, !showOrganization)}
                    alt=""
                    className="h-9 w-9 rounded-full border border-slate-200 object-cover bg-white shadow-xs"
                  />
                  <span>{row.name}</span>
                </div>
              </td>
              {showOrganization ? (
                <td className="whitespace-nowrap px-4 py-3">{row.organizationName || '—'}</td>
              ) : null}
              <td className="px-4 py-3">{row.ridesOffered}</td>
              <td className="px-4 py-3">{row.ridesCompleted}</td>
              <td className="whitespace-nowrap px-4 py-3">{ratingLabel(row)}</td>
              <td className="whitespace-nowrap px-4 py-3">
                {row.netFuelSavedLitres.toFixed(2)} L
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {row.netAvoidedCo2eKg.toFixed(2)} kg
              </td>
              <td className="whitespace-nowrap px-4 py-3">{money(row.costSavedInr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BoardSection({
  title,
  rows,
  showOrganization,
}: {
  title: string;
  rows: BoardRow[];
  showOrganization: boolean;
}) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <span className="text-sm text-slate-500">{rows.length} ranked</span>
      </div>
      {rows.length ? (
        <BoardTable rows={rows} showOrganization={showOrganization} />
      ) : (
        <p className="px-4 py-8 text-center text-sm text-slate-500">
          No eligible rides are available in this view yet.
        </p>
      )}
    </section>
  );
}

export function LeaderboardPage() {
  const { orgId } = useParams();
  const platform = !orgId;
  const currentOrg = orgId ? DEMO_ORGANIZATIONS.find((org) => org.id === orgId) : null;
  const [sort, setSort] = useState<SortKey>(platform ? 'fuel' : 'rides');
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeFilter, setTimeFilter] = useState('This Month');
  const [activeTab, setActiveTab] = useState<'Top Riders' | 'Top Drivers' | 'Top Organizations'>('Top Riders');

  useEffect(() => {
    if (!platform && activeTab === 'Top Organizations') {
      setActiveTab('Top Riders');
    }
  }, [activeTab, platform]);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ sort });
    if (orgId) query.set('org', orgId);

    setLoading(true);
    setError(null);
    apiJson<Leaderboard>(`/api/leaderboard?${query.toString()}`, { signal: controller.signal })
      .then((data) => {
        if (!isLeaderboard(data)) throw new Error('The leaderboard response was incomplete.');
        setBoard(data);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setBoard(null);
        setError(err instanceof Error ? err.message : 'Could not load the leaderboard.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [orgId, sort]);

  const visibleTabs = platform
    ? (['Top Riders', 'Top Drivers', 'Top Organizations'] as const)
    : (['Top Riders', 'Top Drivers'] as const);

  // Scoped podium rows strictly filtered by orgId when viewing an organization dashboard
  const scopedMembers = DEMO_MEMBERS.filter((m) => platform || m.organization_id === orgId)
    .map((m) => {
      const metrics = COMMUTER_LEADERBOARD_METRICS.find(([id]) => id === m.id);
      const score = metrics ? metrics[1] * 60 + Math.round(metrics[5] * 10) : 450;
      return {
        name: m.name,
        role: m.role.toLowerCase(),
        org: m.org,
        score,
        pts: `${score.toLocaleString('en-IN')} pts`,
      };
    })
    .sort((a, b) => b.score - a.score);

  const scopedRiders = scopedMembers
    .filter((m) => m.role === 'rider')
    .map((item, idx) => ({ rank: idx + 1, name: item.name, pts: item.pts, org: item.org }));

  const scopedDrivers = scopedMembers
    .filter((m) => m.role === 'driver')
    .map((item, idx) => ({ rank: idx + 1, name: item.name, pts: item.pts, org: item.org }));

  const scopedOrgs = platform
    ? DEMO_ORGANIZATIONS.map((org) => {
        const metrics = ORGANIZATION_LEADERBOARD_METRICS.find((item) => item.id === org.id);
        const score = metrics ? Math.round(metrics.netFuelSavedLitres * 90) : 1000;
        return {
          name: org.name,
          org: org.location,
          score,
          pts: `${score.toLocaleString('en-IN')} pts`,
        };
      })
        .sort((a, b) => b.score - a.score)
        .map((item, idx) => ({ rank: idx + 1, name: item.name, pts: item.pts, org: item.org }))
    : [];

  const activeEntries =
    activeTab === 'Top Riders'
      ? scopedRiders
      : activeTab === 'Top Drivers'
        ? scopedDrivers
        : scopedOrgs;
  const activePodium = activeEntries.slice(0, 3);
  const activeRanks = activeEntries.slice(3, 7);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-slate-900">Leaderboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            {platform
              ? 'Top contributors and eco champions across the platform.'
              : `Top contributors and eco champions at ${currentOrg?.name || 'your organization'}.`}
          </p>
        </div>
        <div>
          <select
            value={timeFilter}
            onChange={(e) => setTimeFilter(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 pr-8 text-sm font-medium text-slate-700 shadow-xs outline-none transition focus:border-emerald-500"
          >
            <option value="This Week">This Week</option>
            <option value="This Month">This Month</option>
            <option value="All Time">All Time</option>
          </select>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex border-b border-slate-200">
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`relative pb-3 px-4 text-sm font-medium transition-colors ${
                isActive ? 'text-emerald-700 font-semibold' : 'text-slate-500 hover:text-slate-700'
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

      {/* Podium Visualization */}
      <div className="card p-6 sm:p-8 bg-gradient-to-b from-white to-slate-50/50 rounded-2xl border border-slate-200/80 shadow-xs">
        {activePodium.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No ranked contributors recorded for this category yet.
          </p>
        ) : (
          <div className="flex items-end justify-center gap-3 sm:gap-6 pt-4 pb-2">
            {/* #2 Rank (Left) */}
            {activePodium[1] ? (
              <div className="flex flex-col items-center flex-1 max-w-[200px]">
                <div className="relative mb-3">
                  <img
                    src={getEntityAvatar(activePodium[1].name, activeTab === 'Top Organizations')}
                    alt=""
                    className="h-16 w-16 sm:h-20 sm:w-20 rounded-full border-4 border-slate-200 object-cover bg-white shadow-sm"
                  />
                  <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 border-2 border-white shadow-xs">
                    2
                  </span>
                </div>
                <div className="w-full rounded-2xl border border-slate-200/70 bg-white/80 p-4 text-center shadow-xs">
                  <p className="font-bold text-slate-900 text-sm sm:text-base leading-tight truncate">
                    {activePodium[1].name}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-emerald-700">{activePodium[1].pts}</p>
                </div>
              </div>
            ) : null}

            {/* #1 Rank (Center, Highest) */}
            {activePodium[0] ? (
              <div className="flex flex-col items-center flex-1 max-w-[220px] -translate-y-4">
                <div className="relative mb-3">
                  <img
                    src={getEntityAvatar(activePodium[0].name, activeTab === 'Top Organizations')}
                    alt=""
                    className="h-20 w-20 sm:h-24 sm:w-24 rounded-full border-4 border-amber-300 ring-4 ring-amber-100 object-cover bg-white shadow-md"
                  />
                  <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-xs font-bold text-white border-2 border-white shadow-xs">
                    1
                  </span>
                </div>
                <div className="w-full rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5 text-center shadow-xs">
                  <p className="font-bold text-slate-900 text-sm sm:text-lg leading-tight truncate">
                    {activePodium[0].name}
                  </p>
                  <p className="mt-1 text-sm font-extrabold text-amber-800">{activePodium[0].pts}</p>
                </div>
              </div>
            ) : null}

            {/* #3 Rank (Right) */}
            {activePodium[2] ? (
              <div className="flex flex-col items-center flex-1 max-w-[200px]">
                <div className="relative mb-3">
                  <img
                    src={getEntityAvatar(activePodium[2].name, activeTab === 'Top Organizations')}
                    alt=""
                    className="h-16 w-16 sm:h-20 sm:w-20 rounded-full border-4 border-orange-200 object-cover bg-white shadow-sm"
                  />
                  <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-orange-200 text-xs font-bold text-orange-800 border-2 border-white shadow-xs">
                    3
                  </span>
                </div>
                <div className="w-full rounded-2xl border border-slate-200/70 bg-white/80 p-4 text-center shadow-xs">
                  <p className="font-bold text-slate-900 text-sm sm:text-base leading-tight truncate">
                    {activePodium[2].name}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-emerald-700">{activePodium[2].pts}</p>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* List of ranks 4 and 5 */}
        {activeRanks.length > 0 ? (
          <div className="mt-6 divide-y divide-slate-100 border-t border-slate-100 pt-3">
            {activeRanks.map((r) => (
              <div key={r.rank} className="flex items-center justify-between py-3 px-2 hover:bg-slate-50/60 rounded-xl transition-colors">
                <div className="flex items-center gap-4">
                  <span className="w-5 text-center text-sm font-bold text-slate-400">{r.rank}</span>
                  <img
                    src={getEntityAvatar(r.name, activeTab === 'Top Organizations')}
                    alt=""
                    className="h-10 w-10 rounded-full border border-slate-200 object-cover bg-white"
                  />
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">{r.name}</p>
                    <p className="text-xs text-slate-400">{r.org}</p>
                  </div>
                </div>
                <span className="font-bold text-slate-800 text-sm">{r.pts}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {loading ? <LoadingState /> : null}
      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

      {/* Metrics & Analytics breakdown */}
      {board ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              label={board.labels.fuel}
              value={`${board.summary.netFuelSavedLitres.toFixed(1)} L`}
              icon={Fuel}
              tone="bg-emerald-50 text-emerald-700"
            />
            <StatCard
              label={board.labels.co2e}
              value={`${board.summary.netAvoidedCo2eKg.toFixed(1)} kg`}
              icon={Leaf}
              tone="bg-teal-50 text-teal-700"
            />
            <StatCard
              label={board.labels.cost}
              value={money(board.summary.costSavedInr)}
              icon={Wallet}
              tone="bg-amber-50 text-amber-700"
            />
            <StatCard
              label="Rides offered"
              value={String(board.summary.ridesOffered)}
              icon={Route}
              tone="bg-blue-50 text-blue-700"
            />
            <StatCard
              label="Rides completed"
              value={String(board.summary.ridesCompleted)}
              icon={Route}
              tone="bg-violet-50 text-violet-700"
            />
          </div>
          <section className="card p-5" aria-labelledby="leaderboard-sort">
            <p
              id="leaderboard-sort"
              className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              Rank by
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" role="group" aria-label="Leaderboard ranking">
              {SORTS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  className={`w-full px-4 py-2.5 rounded-xl text-sm font-medium transition ${sort === option.key ? 'btn-p bg-emerald-600 text-white' : 'btn'}`}
                  aria-pressed={sort === option.key}
                  onClick={() => setSort(option.key)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>

          {platform ? (
            <BoardSection title="Organizations" rows={board.organizations} showOrganization={false} />
          ) : null}
          <BoardSection
            title={platform ? 'Commuters' : 'Commuters in this organization'}
            rows={board.commuters}
            showOrganization={platform}
          />
          <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
            <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            {board.assumptions}
          </p>
        </>
      ) : null}
    </div>
  );
}
