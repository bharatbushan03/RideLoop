import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

import { apiJson } from '../lib/api';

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
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setSort(platform ? 'fuel' : 'rides');
  }, [platform, orgId]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ sort });
    if (orgId) params.set('org', orgId);
    apiJson<Leaderboard>(`/api/leaderboard?${params.toString()}`, { signal: controller.signal })
      .then((data) => {
        if (cancelled) return;
        setBoard(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return;
        setBoard(null);
        setError(err instanceof Error ? err.message : 'Could not load the leaderboard.');
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [orgId, sort, tick]);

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
        <button
          type="button"
          className="btn self-start"
          onClick={() => {
            setRefreshing(true);
            setTick((value) => value + 1);
          }}
          disabled={refreshing}
          aria-label="Refresh leaderboard"
        >
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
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

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <p>{error}</p>
          <button type="button" className="btn mt-3" onClick={() => setTick((value) => value + 1)}>
            Retry
          </button>
        </div>
      ) : null}

      {loading && !board ? (
        <p className="mb-4 text-sm text-slate-500" role="status">
          Loading leaderboard…
        </p>
      ) : null}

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
