import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

type SortKey = 'fuel' | 'co2' | 'cost' | 'rides' | 'rating';

type BoardRow = {
  rank: number;
  id: string;
  name: string;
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

const LABELS: Leaderboard['labels'] = {
  fuel: 'Estimated fuel saved',
  co2e: 'Estimated CO2e avoided',
  cost: 'Estimated cost saved',
  rides: 'Rides offered',
  rating: 'Driver rating',
};

const ASSUMPTIONS =
  'Sample leaderboard. Cost is estimated fuel saved × ₹105/L. Savings count only completed rides that carried another person.';

/** Sample rows so the board is readable before live rides exist. Cost = fuel × ₹105. */
const MOCK_ORGANIZATIONS: BoardRow[] = [
  row('org-north', 'North Campus', 48, 41, 4.6, 86, 126.4, 292.1),
  row('org-riverside', 'Riverside Institute', 36, 29, 4.4, 54, 98.2, 226.8),
  row('org-city', 'City Polytechnic', 31, 22, 4.8, 41, 74.5, 172.1),
  row('org-lakeside', 'Lakeside College', 22, 18, 4.2, 27, 51.8, 119.6),
  row('org-hillview', 'Hillview Academy', 14, 9, 4.9, 12, 28.3, 65.4),
];

const MOCK_COMMUTERS: BoardRow[] = [
  row('commuter-asha', 'Asha Menon', 18, 16, 4.8, 24, 42.6, 98.4, 'North Campus'),
  row('commuter-rohan', 'Rohan Iyer', 14, 12, 4.6, 18, 36.1, 83.4, 'Riverside Institute'),
  row('commuter-meera', 'Meera Kapoor', 12, 11, 4.9, 15, 31.4, 72.5, 'City Polytechnic'),
  row('commuter-kabir', 'Kabir Shah', 11, 9, 4.3, 11, 27.8, 64.2, 'North Campus'),
  row('commuter-ananya', 'Ananya Rao', 9, 8, 4.7, 9, 22.5, 52, 'Lakeside College'),
  row('commuter-dev', 'Dev Patel', 8, 6, 5, 7, 18.2, 42, 'Hillview Academy'),
  row('commuter-priya', 'Priya Sen', 7, 6, 4.5, 8, 16.2, 37.4, 'North Campus'),
  row('commuter-sara', 'Sara Thomas', 7, 6, 4.4, 6, 15.6, 36, 'Riverside Institute'),
  row('commuter-vikram', 'Vikram Nair', 6, 4, null, 0, 11.3, 26.1, 'City Polytechnic'),
  row('commuter-neha', 'Neha Gupta', 5, 5, 4.1, 4, 9.4, 21.7, 'North Campus'),
  row('commuter-arjun', 'Arjun Das', 4, 2, null, 0, 6.8, 15.7, 'Lakeside College'),
  row('commuter-omar', 'Omar Ali', 3, 3, 4.2, 3, 7.1, 16.4, 'North Campus'),
];

function row(
  id: string,
  name: string,
  ridesOffered: number,
  ridesCompleted: number,
  ratingAvg: number | null,
  ratingCount: number,
  netFuelSavedLitres: number,
  netAvoidedCo2eKg: number,
  organizationName?: string,
): BoardRow {
  return {
    rank: 0,
    id,
    name,
    organizationName,
    ridesOffered,
    ridesCompleted,
    ratingAvg,
    ratingCount,
    netFuelSavedLitres,
    netAvoidedCo2eKg,
    costSavedInr: Math.round(netFuelSavedLitres * 105),
  };
}

function sortValue(entry: BoardRow, sort: SortKey) {
  if (sort === 'co2') return entry.netAvoidedCo2eKg;
  if (sort === 'cost') return entry.costSavedInr;
  if (sort === 'rides') return entry.ridesOffered;
  if (sort === 'rating') return entry.ratingCount > 0 && entry.ratingAvg != null ? entry.ratingAvg : -1;
  return entry.netFuelSavedLitres;
}

function rankRows(rows: BoardRow[], sort: SortKey) {
  return [...rows]
    .sort((a, b) => sortValue(b, sort) - sortValue(a, sort) || a.name.localeCompare(b.name))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

function summarize(rows: BoardRow[]): Leaderboard['summary'] {
  return rows.reduce(
    (total, entry) => {
      total.ridesOffered += entry.ridesOffered;
      total.ridesCompleted += entry.ridesCompleted;
      total.netFuelSavedLitres += entry.netFuelSavedLitres;
      total.netAvoidedCo2eKg += entry.netAvoidedCo2eKg;
      total.costSavedInr += entry.costSavedInr;
      return total;
    },
    {
      ridesOffered: 0,
      ridesCompleted: 0,
      netFuelSavedLitres: 0,
      netAvoidedCo2eKg: 0,
      costSavedInr: 0,
    },
  );
}

function mockLeaderboard(sort: SortKey, platform: boolean): Leaderboard {
  const commuters = platform
    ? MOCK_COMMUTERS
    : MOCK_COMMUTERS.filter((entry) => entry.organizationName === 'North Campus');
  const organizations = platform ? MOCK_ORGANIZATIONS : [];
  return {
    scope: { type: platform ? 'platform' : 'organization', organizationId: platform ? null : 'org-north' },
    sort,
    labels: LABELS,
    assumptions: ASSUMPTIONS,
    summary: summarize(platform ? organizations : commuters),
    organizations: rankRows(organizations, sort),
    commuters: rankRows(commuters, sort),
  };
}

function money(value: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

function ratingLabel(row: BoardRow) {
  if (row.ratingAvg == null || row.ratingCount < 1) return 'No ratings';
  return `${row.ratingAvg.toFixed(1)} (${row.ratingCount})`;
}

export function LeaderboardPage() {
  const { orgId } = useParams();
  const platform = !orgId;
  const [sort, setSort] = useState<SortKey>(platform ? 'fuel' : 'rides');
  const board = useMemo(() => mockLeaderboard(sort, platform), [sort, platform]);

  useEffect(() => {
    setSort(platform ? 'fuel' : 'rides');
  }, [platform, orgId]);

  const summary = board?.summary;
  const scopeLabel = platform ? 'All organizations' : 'This organization';

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{scopeLabel}</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Leaderboard</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            {platform
              ? 'Who saved the most, and which organizations offered the most rides.'
              : 'Commuters in this organization, ranked by the rides they offered and the savings those trips created.'}
          </p>
        </div>
      </header>

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
          Rank by
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Leaderboard ranking">
          {SORTS.map((option) => (
            <button
              key={option.key}
              type="button"
              className={sort === option.key ? 'btn-p' : 'btn'}
              aria-pressed={sort === option.key}
              onClick={() => setSort(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {summary ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card p-4">
            <p className="text-sm text-slate-500">{board?.labels.fuel}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900 sm:text-3xl">
              {summary.netFuelSavedLitres.toFixed(1)} L
            </p>
          </div>
          <div className="card p-4">
            <p className="text-sm text-slate-500">{board?.labels.co2e}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900 sm:text-3xl">
              {summary.netAvoidedCo2eKg.toFixed(1)} kg
            </p>
          </div>
          <div className="card p-4">
            <p className="text-sm text-slate-500">{board?.labels.cost}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900 sm:text-3xl">
              {money(summary.costSavedInr)}
            </p>
          </div>
          <div className="card p-4">
            <p className="text-sm text-slate-500">Rides offered</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900 sm:text-3xl">
              {summary.ridesOffered}
            </p>
          </div>
        </div>
      ) : null}

      {board && platform ? (
        <section className="card mt-6 overflow-x-auto">
          <h2 className="px-4 pt-4 text-sm font-medium text-slate-700">
            Organizations
            <span className="ml-2 font-normal text-slate-400">({board.organizations.length})</span>
          </h2>
          {board.organizations.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No organization rides are available yet.</p>
          ) : (
            <BoardTable rows={board.organizations} showOrganization={false} />
          )}
        </section>
      ) : null}

      {board ? (
        <section className="card mt-6 overflow-x-auto">
          <h2 className="px-4 pt-4 text-sm font-medium text-slate-700">
            {platform ? 'Commuters' : 'Commuters in this organization'}
            <span className="ml-2 font-normal text-slate-400">({board.commuters.length})</span>
          </h2>
          {board.commuters.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No offered rides in this view yet.</p>
          ) : (
            <BoardTable rows={board.commuters} showOrganization={platform} />
          )}
        </section>
      ) : null}

      {board ? <p className="mt-4 text-xs text-slate-500">{board.assumptions}</p> : null}
    </div>
  );
}

function BoardTable({ rows, showOrganization }: { rows: BoardRow[]; showOrganization: boolean }) {
  return (
    <table className="min-w-[850px] w-full text-left text-sm">
      <thead className="text-xs uppercase text-slate-500">
        <tr>
          <th className="whitespace-nowrap px-4 py-3">Rank</th>
          <th className="whitespace-nowrap">Name</th>
          {showOrganization ? <th className="whitespace-nowrap">Organization</th> : null}
          <th className="whitespace-nowrap">Rides offered</th>
          <th className="whitespace-nowrap">Completed</th>
          <th className="whitespace-nowrap">Rating</th>
          <th className="whitespace-nowrap">Fuel</th>
          <th className="whitespace-nowrap">CO2e</th>
          <th className="whitespace-nowrap pr-4">Cost</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className="border-t border-slate-100">
            <td className="px-4 py-3 font-medium">{row.rank}</td>
            <td className="py-3 font-medium text-slate-900">{row.name}</td>
            {showOrganization ? <td className="whitespace-nowrap">{row.organizationName}</td> : null}
            <td>{row.ridesOffered}</td>
            <td>{row.ridesCompleted}</td>
            <td className="whitespace-nowrap">{ratingLabel(row)}</td>
            <td className="whitespace-nowrap">{row.netFuelSavedLitres.toFixed(2)} L</td>
            <td className="whitespace-nowrap">{row.netAvoidedCo2eKg.toFixed(2)} kg</td>
            <td className="pr-4">{money(row.costSavedInr)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
