import assert from 'node:assert/strict';
import test from 'node:test';

import {
  UNATTRIBUTED,
  categoryFor,
  createCollector,
  healthFrom,
  normalizeRoute,
  organizationRows,
  percentile,
  shouldMeasure,
  summarize,
  windowMinutes,
} from './metrics.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';

test('routes lose query strings and record ids', () => {
  assert.equal(normalizeRoute('/rest/v1/rides?select=*'), '/rest/v1/rides');
  assert.equal(
    normalizeRoute('/api/rides/11111111-1111-4111-8111-111111111111'),
    '/api/rides/{id}',
  );
  assert.equal(categoryFor('/rest/v1/ride_requests'), 'bookings');
  assert.equal(shouldMeasure('/api/health'), false);
  assert.equal(windowMinutes('15'), 15);
  assert.equal(windowMinutes('nope'), 60);
});

test('empty telemetry is unknown, not healthy', () => {
  const end = new Date('2026-10-17T12:00:00.000Z');
  const start = new Date(end.getTime() - 60 * 60000);
  const summary = summarize([], { start, end });
  assert.equal(summary.measured, false);
  assert.equal(summary.healthStatus, 'unknown');
  assert.equal(summary.requests.total, 0);
  assert.equal(summary.errorRatePercent, null);
  assert.equal(healthFrom({ measured: true, errorRatePercent: 0, p95Ms: 100 }), 'healthy');
});

test('server errors set the rate and another organization is excluded', () => {
  const end = new Date('2026-10-17T12:00:00.000Z');
  const start = new Date(end.getTime() - 60 * 60000);
  const minute = '2026-10-17T11:30:00.000Z';
  const rows = [
    {
      bucket_minute: minute,
      organization_id: ORG_A,
      category: 'rides',
      status_class: 2,
      requests: 8,
      duration_sum_ms: 800,
      hist: [8, 0, 0, 0, 0, 0, 0, 0],
    },
    {
      bucket_minute: minute,
      organization_id: ORG_A,
      category: 'rides',
      status_class: 5,
      requests: 2,
      duration_sum_ms: 4000,
      hist: [0, 0, 0, 0, 0, 0, 2, 0],
    },
    {
      bucket_minute: minute,
      organization_id: ORG_B,
      category: 'rides',
      status_class: 5,
      requests: 50,
      duration_sum_ms: 50000,
      hist: [0, 0, 0, 0, 0, 0, 0, 50],
    },
  ];
  const summary = summarize(rows, { start, end, organizationId: ORG_A });
  assert.equal(summary.requests.total, 10);
  assert.equal(summary.requests.failed, 2);
  assert.equal(summary.errorRatePercent, 20);
  assert.equal(summary.healthStatus, 'unhealthy');
  const table = organizationRows(
    rows,
    [
      { id: ORG_A, name: 'MIET', status: 'active' },
      { id: ORG_B, name: 'Other', status: 'active' },
    ],
    start,
    end,
  );
  assert.equal(table[0].id, ORG_B);
  assert.equal(table.find((row) => row.id === ORG_A).requests, 10);
});

test('collector keeps client errors out of the failure count', () => {
  const collector = createCollector(() => new Date('2026-10-17T11:30:10.000Z').getTime());
  collector.add({ path: '/api/rides', status: 200, ms: 40, organizationId: ORG_A });
  collector.add({ path: '/api/rides', status: 400, ms: 20, organizationId: ORG_A });
  collector.add({ path: '/api/health', status: 500, ms: 10, organizationId: ORG_A });
  const end = new Date('2026-10-17T12:00:00.000Z');
  const start = new Date(end.getTime() - 60 * 60000);
  const summary = summarize(collector.snapshot(), { start, end, organizationId: ORG_A });
  assert.equal(summary.requests.total, 2);
  assert.equal(summary.requests.failed, 0);
  assert.equal(summary.requests.clientErrors, 1);
  assert.equal(summary.requests.successful, 1);
  assert.equal(percentile(summary.categories && [1, 1, 0, 0, 0, 0, 0, 0], 0.95), 100);
  assert.equal(collector.snapshot()[0].organization_id, ORG_A);
  collector.add({ path: '/auth/v1/token', status: 200, ms: 30 });
  assert.equal(
    collector.snapshot().some((row) => row.organization_id === UNATTRIBUTED),
    true,
  );
});
