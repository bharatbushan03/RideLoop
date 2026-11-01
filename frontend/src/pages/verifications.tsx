import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

import { apiJson } from '../lib/api';

type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'expired';

type Submission = {
  id: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  organizationName: string | null;
  verificationType: 'vehicle' | 'insurance';
  status: VerificationStatus;
  isDevMock: boolean;
  documentUrl: string | null;
  documentUrlBack: string | null;
  metadata: Record<string, unknown>;
  notes: string | null;
  verifiedAt: string | null;
  expiresAt: string | null;
  updatedAt: string;
};

type ListResponse = { rows: Submission[]; total: number };

const filters = ['all', 'pending', 'verified', 'rejected'] as const;
type Filter = (typeof filters)[number];

function labelFor(type: Submission['verificationType']): string {
  return type === 'vehicle' ? 'Vehicle details & RC' : 'Insurance policy';
}

function statusClass(status: VerificationStatus): string {
  if (status === 'verified') return 'bg-emerald-100 text-emerald-800';
  if (status === 'pending') return 'bg-amber-100 text-amber-800';
  if (status === 'rejected') return 'bg-red-100 text-red-800';
  return 'bg-slate-100 text-slate-700';
}

export function VerificationsPage() {
  const { orgId } = useParams<{ orgId?: string }>();
  const [rows, setRows] = useState<Submission[]>([]);
  const [filter, setFilter] = useState<Filter>('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ limit: '100', offset: '0' });
      if (orgId) query.set('org', orgId);
      const response = await apiJson<ListResponse>(`/api/driver-verifications?${query.toString()}`);
      setRows(response.rows ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load document submissions.');
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleRows = useMemo(
    () => (filter === 'all' ? rows : rows.filter((row) => row.status === filter)),
    [filter, rows],
  );

  async function review(row: Submission, status: 'verified' | 'rejected') {
    if (
      status === 'verified' &&
      !window.confirm(
        `Approve ${labelFor(row.verificationType)} for ${row.fullName || 'this member'}?`,
      )
    ) {
      return;
    }
    const notes =
      status === 'rejected'
        ? window.prompt('Why is this document being rejected?', row.notes || '')
        : 'Approved after admin document review.';
    if (status === 'rejected' && notes === null) return;

    setBusyId(row.id);
    setError(null);
    try {
      await apiJson(`/api/driver-verifications/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          notes: notes || 'Document does not meet review requirements.',
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the review.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900">
          {orgId ? 'Organization offer ride document review' : 'Offer ride document review'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review vehicle details and RC documents submitted from the mobile app. An approved RC is
          enough for a member to publish a ride. Insurance is not required.
        </p>
      </header>

      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((value) => (
          <button
            key={value}
            type="button"
            className={`rounded-full border px-3 py-1.5 text-sm ${
              filter === value
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
            onClick={() => setFilter(value)}
          >
            {value[0].toUpperCase() + value.slice(1)}
          </button>
        ))}
        <button
          type="button"
          className="btn ml-auto"
          onClick={() => void load()}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {error ? (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}
      {loading ? (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Loading submissions…
        </p>
      ) : null}
      {!loading && !visibleRows.length ? (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          No document submissions match this filter.
        </p>
      ) : null}

      <div className="grid gap-4">
        {visibleRows.map((row) => (
          <article
            key={row.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">{labelFor(row.verificationType)}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {row.fullName || 'Unknown member'} · {row.email || 'No email'}
                  {row.organizationName ? ` · ${row.organizationName}` : ''}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(row.status)}`}
              >
                {row.status.replace('_', ' ')}
              </span>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="grid grid-cols-2 gap-3">
                {row.documentUrl ? (
                  <a href={row.documentUrl} target="_blank" rel="noreferrer" className="block">
                    <img
                      src={row.documentUrl}
                      alt={`${labelFor(row.verificationType)} document`}
                      className="h-48 w-full rounded-lg border border-slate-200 object-contain"
                    />
                    <span className="mt-1 block text-xs text-indigo-700">
                      Open primary document
                    </span>
                  </a>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                    No primary document uploaded
                  </div>
                )}
                {row.documentUrlBack ? (
                  <a href={row.documentUrlBack} target="_blank" rel="noreferrer" className="block">
                    <img
                      src={row.documentUrlBack}
                      alt="Document reverse side"
                      className="h-48 w-full rounded-lg border border-slate-200 object-contain"
                    />
                    <span className="mt-1 block text-xs text-indigo-700">Open reverse side</span>
                  </a>
                ) : null}
              </div>

              <div className="rounded-lg bg-slate-50 p-4">
                <h3 className="text-sm font-medium text-slate-800">Submitted details</h3>
                <dl className="mt-2 space-y-1 text-sm">
                  {Object.entries(row.metadata || {}).map(([key, value]) => (
                    <div key={key} className="flex gap-2">
                      <dt className="text-slate-500">{key}:</dt>
                      <dd className="break-words text-slate-800">{String(value)}</dd>
                    </div>
                  ))}
                </dl>
                {row.notes ? (
                  <p className="mt-3 text-sm text-slate-600">Note: {row.notes}</p>
                ) : null}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {row.status !== 'verified' ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busyId === row.id}
                  onClick={() => void review(row, 'verified')}
                >
                  Approve document
                </button>
              ) : null}
              {row.status !== 'rejected' ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busyId === row.id}
                  onClick={() => void review(row, 'rejected')}
                >
                  Reject with feedback
                </button>
              ) : null}
              {row.expiresAt ? (
                <span className="text-xs text-slate-500">
                  Valid until {new Date(row.expiresAt).toLocaleDateString()}
                </span>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
