import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  X,
  Search,
  ChevronUp,
  ChevronDown,
  Inbox,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { ResponsiveContainer } from 'recharts';

const G = [
  'Active',
  'Completed',
  'Confirmed',
  'Resolved',
  'Success',
  'Published',
  'Connected',
  'Low',
];
const A = ['Pending', 'Scheduled', 'New', 'Under Review', 'Draft', 'Medium'];
const R = ['Suspended', 'Cancelled', 'Dismissed', 'Failed', 'High', 'Archived'];
export const Badge = ({ s }: { s: string }) => {
  const c = G.includes(s)
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
    : A.includes(s)
      ? 'bg-amber-50 text-amber-800 ring-amber-200'
      : R.includes(s)
        ? 'bg-red-50 text-red-700 ring-red-200'
        : 'bg-sky-50 text-sky-700 ring-sky-200';
  const m = G.includes(s) ? '●' : A.includes(s) ? '◐' : R.includes(s) ? '✕' : '○';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${c}`}
    >
      <span aria-hidden>{m}</span>
      {s}
    </span>
  );
};

const TC = createContext<(m: string, err?: boolean) => void>(() => {});
export const useToast = () => useContext(TC);
export function ToastProvider({ children }: any) {
  const [t, setT] = useState<{ m: string; err?: boolean }[]>([]);
  const push = (m: string, err?: boolean) => {
    const o = { m, err };
    setT((x) => [...x, o]);
    setTimeout(() => setT((x) => x.filter((y) => y !== o)), 3000);
  };
  return (
    <TC.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] space-y-2" role="status" aria-live="polite">
        {t.map((x, i) => (
          <div
            key={i}
            className={`flex items-center gap-2 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${x.err ? 'bg-red-600' : 'bg-slate-800'}`}
          >
            <CheckCircle2 size={16} />
            {x.m}
          </div>
        ))}
      </div>
    </TC.Provider>
  );
}

export const Modal = ({ title, onClose, children, side }: any) => {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  return (
    <div
      className={`fixed inset-0 z-50 flex bg-slate-900/40 ${side ? 'justify-end' : 'items-center justify-center p-4'}`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`bg-white overflow-auto shadow-xl ${side ? 'h-full w-full max-w-md p-5' : 'w-full max-w-lg max-h-[90vh] rounded-xl p-5'}`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button aria-label="Close" className="rounded p-1 hover:bg-slate-100" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
export const Confirm = ({ title, text, label = 'Confirm', danger, onOk, onClose }: any) => (
  <Modal title={title} onClose={onClose}>
    <p className="text-sm text-slate-600">{text}</p>
    <div className="mt-5 flex justify-end gap-2">
      <button className="btn" onClick={onClose}>
        Cancel
      </button>
      <button
        className={`btn ${danger ? 'btn-d' : 'btn-p'}`}
        onClick={() => {
          onOk();
          onClose();
        }}
      >
        {label}
      </button>
    </div>
  </Modal>
);
export const Empty = ({
  text = 'No results found',
  sub = 'Try changing your search or filters.',
}: any) => (
  <div className="py-14 text-center text-slate-500">
    <Inbox className="mx-auto mb-2" size={32} />
    <p className="font-medium text-slate-700">{text}</p>
    <p className="text-sm">{sub}</p>
  </div>
);
export const ErrorState = ({ onRetry }: any) => (
  <div className="py-14 text-center">
    <AlertTriangle className="mx-auto mb-2 text-red-500" size={32} />
    <p className="font-medium">Could not load data</p>
    <p className="text-sm text-slate-500">Check your connection and retry.</p>
    <button className="btn mt-3" onClick={onRetry}>
      Retry
    </button>
  </div>
);
export const Skeleton = ({ rows = 6 }: any) => (
  <div className="space-y-2 p-4">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-8 animate-pulse rounded bg-slate-100" />
    ))}
  </div>
);
export const PageHeader = ({ title, sub, children }: any) => (
  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {sub && <p className="text-sm text-slate-500">{sub}</p>}
    </div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);
export const Stat = ({ label, value, icon: I, tone = 'brand' }: any) => (
  <div className="card p-4">
    <div className="flex items-center justify-between">
      <p className="text-sm text-slate-500">{label}</p>
      <span
        className={`rounded-lg p-1.5 ${tone === 'teal' ? 'bg-teal-50 text-teal-700' : 'bg-brand-50 text-brand-600'}`}
      >
        <I size={16} />
      </span>
    </div>
    <p className="mt-2 text-2xl font-semibold">
      {typeof value === 'number' ? value.toLocaleString() : value}
    </p>
  </div>
);
export const ChartCard = ({ title, children, right }: any) => (
  <div className="card p-4">
    <div className="mb-3 flex items-center justify-between">
      <h3 className="font-medium">{title}</h3>
      {right}
    </div>
    <div className="h-60">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  </div>
);
export const Field = ({ label, children }: any) => (
  <label className="block text-sm">
    <span className="mb-1 block font-medium text-slate-700">{label}</span>
    {children}
  </label>
);
export const Toggle = ({ label, on: o = false }: any) => {
  const [on, setOn] = useState(o);
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-sm">{label}</span>
      <button
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => setOn(!on)}
        className={`h-6 w-11 rounded-full p-0.5 transition ${on ? 'bg-brand-600' : 'bg-slate-300'}`}
      >
        <span
          className={`block h-5 w-5 rounded-full bg-white transition ${on ? 'translate-x-5' : ''}`}
        />
      </button>
    </div>
  );
};
export const Timeline = ({ items }: { items: string[] }) => (
  <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
    {items.map((t, i) => (
      <li key={i} className="relative text-sm">
        <span className="absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full bg-brand-600" />
        {t}
      </li>
    ))}
  </ol>
);

export type Col = { k: string; label: string; render?: (r: any) => any };
export function DataTable({
  rows,
  cols,
  filters = [],
  searchKeys = [],
  onRow,
  actions,
  pageSize = 8,
  embedded,
}: {
  rows: any[];
  cols: Col[];
  filters?: { k: string; label: string }[];
  searchKeys?: string[];
  onRow?: (r: any) => void;
  actions?: (r: any) => any;
  pageSize?: number;
  embedded?: boolean;
}) {
  const [q, setQ] = useState(''),
    [f, setF] = useState<Record<string, string>>({}),
    [sort, setSort] = useState<{ k: string; d: 1 | -1 } | null>(null),
    [pg, setPg] = useState(0),
    [load, setLoad] = useState(true),
    [err, setErr] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLoad(false), 500);
    return () => clearTimeout(t);
  }, [load]);
  const out = useMemo(() => {
    let r = rows.filter(
      (x) =>
        (!q || searchKeys.some((k) => String(x[k]).toLowerCase().includes(q.toLowerCase()))) &&
        Object.entries(f).every(([k, v]) => !v || x[k] === v),
    );
    if (sort) r = [...r].sort((a, b) => (a[sort.k] > b[sort.k] ? 1 : -1) * sort.d);
    return r;
  }, [rows, q, f, sort]);
  const pages = Math.max(1, Math.ceil(out.length / pageSize)),
    cur = out.slice(pg * pageSize, (pg + 1) * pageSize);
  return (
    <div className={embedded ? '' : 'card'}>
      <div className="flex flex-wrap gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            aria-label="Search"
            placeholder="Search..."
            className="inp pl-9"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPg(0);
            }}
          />
        </div>
        {filters.map((fl) => (
          <select
            key={fl.k}
            aria-label={fl.label}
            className="inp w-auto"
            value={f[fl.k] || ''}
            onChange={(e) => {
              setF({ ...f, [fl.k]: e.target.value });
              setPg(0);
            }}
          >
            <option value="">{fl.label}: All</option>
            {[...new Set(rows.map((r) => r[fl.k]))].map((o: any) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ))}
        <button className="btn" onClick={() => setErr(!err)} title="Demo: toggle error state">
          {err ? 'Hide' : 'Show'} error
        </button>
        <button className="btn" onClick={() => setLoad(true)} title="Demo: reload with skeleton">
          Reload
        </button>
      </div>
      {err ? (
        <ErrorState onRetry={() => setErr(false)} />
      ) : load ? (
        <Skeleton />
      ) : !cur.length ? (
        <Empty
          text={
            q || Object.values(f).some(Boolean) ? 'No results match your search' : 'No records yet'
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y bg-slate-50 text-slate-600">
              <tr>
                {cols.map((c) => (
                  <th
                    key={c.k}
                    className="whitespace-nowrap px-3 py-2 font-medium"
                    aria-sort={
                      sort?.k === c.k ? (sort.d === 1 ? 'ascending' : 'descending') : 'none'
                    }
                  >
                    <button
                      className="inline-flex items-center gap-1"
                      onClick={() =>
                        setSort(sort?.k === c.k ? { k: c.k, d: -sort.d as any } : { k: c.k, d: 1 })
                      }
                    >
                      {c.label}
                      {sort?.k === c.k &&
                        (sort.d === 1 ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                    </button>
                  </th>
                ))}
                {actions && <th className="px-3 py-2">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {cur.map((r, i) => (
                <tr key={r.id || i} className="border-b last:border-0 hover:bg-slate-50">
                  {cols.map((c) => (
                    <td key={c.k} className="whitespace-nowrap px-3 py-2">
                      {c.k === 'status' || c.k === 'priority' ? (
                        <Badge s={r[c.k]} />
                      ) : c.render ? (
                        c.render(r)
                      ) : (
                        r[c.k]
                      )}
                    </td>
                  ))}
                  {actions && (
                    <td className="whitespace-nowrap px-3 py-2">
                      <div className="flex gap-1">
                        {onRow && (
                          <button className="btn !px-2 !py-1" onClick={() => onRow(r)}>
                            View
                          </button>
                        )}
                        {actions(r)}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-between p-3 text-sm text-slate-500">
        <span>{out.length} records</span>
        <div className="flex items-center gap-2">
          <button className="btn !py-1" disabled={pg === 0} onClick={() => setPg(pg - 1)}>
            Prev
          </button>
          Page {pg + 1} of {pages}
          <button className="btn !py-1" disabled={pg + 1 >= pages} onClick={() => setPg(pg + 1)}>
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
