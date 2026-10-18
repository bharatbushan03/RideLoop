/** In-process request measurements. 5xx counts as a failure. 4xx stays a client result. */

export const UNATTRIBUTED = '00000000-0000-0000-0000-000000000000';
export const HIST_EDGES = [50, 100, 200, 400, 800, 1500, 3000];
const WINDOWS = new Set([15, 60, 360, 1440]);

export function normalizeRoute(url) {
  const path = String(url || '/').split('?')[0];
  return path
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, '{id}')
    .replace(/\/\d+(?=\/|$)/g, '/{id}');
}

export function categoryFor(url) {
  const path = normalizeRoute(url).toLowerCase();
  if (path.includes('ride_requests') || path.includes('/bookings')) return 'bookings';
  if (path.includes('/rides')) return 'rides';
  if (path.includes('/profiles') || path.includes('/users')) return 'users';
  if (path.startsWith('/auth') || path.includes('/auth/')) return 'auth';
  if (path.includes('/reports')) return 'reports';
  if (path.includes('/announcements')) return 'announcements';
  return 'other';
}

export function shouldMeasure(url) {
  const path = String(url || '/').split('?')[0];
  return !['/', '/health', '/api/health', '/api/health/ready', '/api/system/health'].includes(path);
}

export function windowMinutes(value) {
  const minutes = Number(value);
  return WINDOWS.has(minutes) ? minutes : 60;
}

export function emptyHist() {
  return Array(HIST_EDGES.length + 1).fill(0);
}

export function addHist(hist, ms) {
  const next = hist ? [...hist] : emptyHist();
  const index = HIST_EDGES.findIndex((edge) => ms <= edge);
  next[index === -1 ? HIST_EDGES.length : index] += 1;
  return next;
}

export function percentile(hist, ratio) {
  const counts = hist ?? emptyHist();
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (!total) return null;
  const target = Math.ceil(total * ratio);
  let seen = 0;
  for (let index = 0; index < counts.length; index += 1) {
    seen += counts[index];
    if (seen >= target) return HIST_EDGES[index] ?? HIST_EDGES[HIST_EDGES.length - 1];
  }
  return HIST_EDGES[HIST_EDGES.length - 1];
}

export function healthFrom({ measured, errorRatePercent, p95Ms }) {
  if (!measured) return 'unknown';
  if (errorRatePercent >= 5 || (p95Ms != null && p95Ms >= 2000)) return 'unhealthy';
  if (errorRatePercent >= 1 || (p95Ms != null && p95Ms >= 800)) return 'degraded';
  return 'healthy';
}

function bucketMinute(at) {
  const date = new Date(at);
  date.setSeconds(0, 0);
  return date.toISOString();
}

export function createCollector(now = () => Date.now()) {
  const buckets = new Map();

  function add(sample) {
    if (!sample || !shouldMeasure(sample.path || '/')) return;
    const minute = bucketMinute(sample.at ?? now());
    const organizationId = sample.organizationId || UNATTRIBUTED;
    const category = sample.category || categoryFor(sample.path || '/');
    const status = Number(sample.status) || 0;
    const statusClass =
      status >= 500 ? 5 : status >= 400 ? 4 : status >= 300 ? 3 : status >= 200 ? 2 : 0;
    const key = `${minute}|${organizationId}|${category}|${statusClass}`;
    const current = buckets.get(key) ?? {
      bucket_minute: minute,
      organization_id: organizationId,
      category,
      status_class: statusClass,
      requests: 0,
      duration_sum_ms: 0,
      hist: emptyHist(),
    };
    current.requests += 1;
    current.duration_sum_ms += Math.max(0, Number(sample.ms) || 0);
    current.hist = addHist(current.hist, Math.max(0, Number(sample.ms) || 0));
    buckets.set(key, current);
  }

  return {
    add,
    snapshot: () => [...buckets.values()],
    restore(rows) {
      for (const row of rows ?? [])
        buckets.set(
          `${row.bucket_minute}|${row.organization_id}|${row.category}|${row.status_class}`,
          row,
        );
    },
    drain() {
      const rows = [...buckets.values()];
      buckets.clear();
      return rows;
    },
  };
}

function inWindow(row, start, end) {
  const at = new Date(row.bucket_minute).getTime();
  return at >= start.getTime() && at < end.getTime();
}

export function summarize(rows, { start, end, organizationId = null }) {
  const selected = (rows ?? []).filter((row) => {
    if (!inWindow(row, start, end)) return false;
    if (!organizationId) return true;
    return row.organization_id === organizationId;
  });
  const hist = emptyHist();
  let total = 0;
  let successful = 0;
  let failed = 0;
  let clientErrors = 0;
  let duration = 0;
  const byCategory = new Map();
  const byMinute = new Map();
  for (const row of selected) {
    const count = row.requests || 0;
    total += count;
    duration += row.duration_sum_ms || 0;
    if (row.status_class === 5) failed += count;
    else if (row.status_class === 4) clientErrors += count;
    else successful += count;
    (row.hist ?? []).forEach((value, index) => {
      hist[index] += value || 0;
    });
    const category = byCategory.get(row.category) ?? {
      category: row.category,
      requests: 0,
      failed: 0,
    };
    category.requests += count;
    if (row.status_class === 5) category.failed += count;
    byCategory.set(row.category, category);
    const minute = byMinute.get(row.bucket_minute) ?? {
      t: row.bucket_minute,
      requests: 0,
      failed: 0,
      hist: emptyHist(),
      duration: 0,
    };
    minute.requests += count;
    minute.duration += row.duration_sum_ms || 0;
    if (row.status_class === 5) minute.failed += count;
    (row.hist ?? []).forEach((value, index) => {
      minute.hist[index] += value || 0;
    });
    byMinute.set(row.bucket_minute, minute);
  }
  const minutes = Math.max(1, (end.getTime() - start.getTime()) / 60000);
  const measured = total > 0;
  const errorRatePercent = measured ? Number(((failed / total) * 100).toFixed(2)) : null;
  const p95Ms = percentile(hist, 0.95);
  return {
    measured,
    requests: {
      total,
      successful,
      failed,
      clientErrors,
      perMinute: measured ? Number((total / minutes).toFixed(2)) : 0,
    },
    latency: {
      averageMs: measured ? Math.round(duration / total) : null,
      p95Ms,
    },
    errorRatePercent,
    healthStatus: healthFrom({ measured, errorRatePercent: errorRatePercent ?? 0, p95Ms }),
    categories: [...byCategory.values()].sort((a, b) => b.requests - a.requests),
    series: [...byMinute.values()]
      .sort((a, b) => a.t.localeCompare(b.t))
      .map((point) => ({
        t: point.t,
        requests: point.requests,
        failed: point.failed,
        p95Ms: percentile(point.hist, 0.95),
      })),
  };
}

export function organizationRows(rows, organizations, start, end) {
  return (organizations ?? [])
    .map((org) => {
      const summary = summarize(rows, { start, end, organizationId: org.id });
      return {
        id: org.id,
        name: org.name,
        status: org.status,
        requests: summary.requests.total,
        perMinute: summary.requests.perMinute,
        successful: summary.requests.successful,
        failed: summary.requests.failed,
        errorRatePercent: summary.errorRatePercent,
        averageMs: summary.latency.averageMs,
        p95Ms: summary.latency.p95Ms,
        healthStatus: summary.healthStatus,
        measured: summary.measured,
      };
    })
    .sort((a, b) => b.requests - a.requests || a.name.localeCompare(b.name));
}

export function mergeRows(stored, memory) {
  const map = new Map();
  for (const row of [...(stored ?? []), ...(memory ?? [])]) {
    const key = `${row.bucket_minute}|${row.organization_id}|${row.category}|${row.status_class}`;
    const current = map.get(key);
    if (!current) {
      map.set(key, {
        ...row,
        requests: row.requests || 0,
        duration_sum_ms: row.duration_sum_ms || 0,
        hist: [...(row.hist ?? emptyHist())],
      });
      continue;
    }
    current.requests += row.requests || 0;
    current.duration_sum_ms += row.duration_sum_ms || 0;
    current.hist = current.hist.map((value, index) => value + (row.hist?.[index] ?? 0));
  }
  return [...map.values()];
}

export function incidentsFor({ summary, database, organizationName }) {
  const now = new Date().toISOString();
  const incidents = [];
  if (database === 'down') {
    incidents.push({
      id: 'database-unreachable',
      severity: 'high',
      scope: organizationName || 'Platform',
      status: 'identified',
      since: now,
      summary: 'The API could not reach the database within the readiness check.',
    });
  }
  if (summary.healthStatus === 'unhealthy' || summary.healthStatus === 'degraded') {
    incidents.push({
      id: `traffic-${summary.healthStatus}`,
      severity: summary.healthStatus === 'unhealthy' ? 'high' : 'medium',
      scope: organizationName || 'Platform',
      status: 'monitoring',
      since: now,
      summary:
        summary.healthStatus === 'unhealthy'
          ? 'Server errors or slow responses are above the unhealthy threshold in this window.'
          : 'Server errors or response time are above the degraded threshold in this window.',
    });
  }
  return incidents;
}
