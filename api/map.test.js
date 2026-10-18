import assert from 'node:assert/strict';
import test from 'node:test';

import {
  analytics,
  mapRide,
  organizationStatus,
  pageWindow,
  parseCoordinate,
  reportDecision,
  scopedOrg,
  toCsv,
} from './map.js';

test('ride seats are remaining seats plus accepted bookings', () => {
  const ride = mapRide({
    id: '1',
    seats_available: 2,
    start_label: 'Home',
    end_label: 'Campus',
    departure_time: '2026-10-17T04:30:00.000Z',
    status: 'active',
    driver: { full_name: 'Asha' },
    organization: { name: 'MIET' },
    requests: [{ status: 'accepted' }, { status: 'pending' }],
  });
  assert.equal(ride.driver, 'Asha');
  assert.equal(ride.start, 'Home');
  assert.equal(ride.dest, 'Campus');
  assert.equal(ride.seats, 3);
  assert.equal(ride.booked, 1);
  assert.equal(ride.date, '2026-10-17');
  assert.equal(ride.time, '10:00');
});

test('list pages reject unbounded limits', () => {
  assert.deepEqual(pageWindow({}), { limit: 50, offset: 0 });
  assert.deepEqual(pageWindow({ limit: '5000', offset: '-4' }), { limit: 100, offset: 0 });
  assert.equal(toCsv([{ name: 'A, B', note: 'say "hi"' }]), '"name","note"\n"A, B","say ""hi"""');
});

test('report decisions only allow the stored statuses', () => {
  assert.equal(reportDecision('deleted'), null);
  assert.equal(reportDecision('open')?.resolved_at, null);
  assert.equal(
    reportDecision('actioned', new Date('2026-10-17T00:00:00.000Z'))?.status,
    'actioned',
  );
});

test('moderators cannot widen their org filter', () => {
  const admin = { role: 'moderator', organizationId: '11111111-1111-4111-8111-111111111111' };
  assert.equal(scopedOrg(admin, '22222222-2222-4222-8222-222222222222'), admin.organizationId);
  assert.equal(scopedOrg({ role: 'admin', organizationId: null }, 'ORG_MIET_001'), null);
});

test('coordinates accept numbers and numeric strings inside range', () => {
  assert.equal(parseCoordinate('32.7273', -90, 90), 32.7273);
  assert.equal(parseCoordinate(91, -90, 90), null);
  assert.equal(parseCoordinate('north', -90, 90), null);
  assert.equal(organizationStatus('Suspended'), 'suspended');
  assert.equal(organizationStatus('deleted'), null);
});

test('analytics counts real rows instead of random numbers', () => {
  const result = analytics({
    orgs: [{ id: 'o1', name: 'MIET' }],
    rides: [
      {
        id: 'r1',
        organization_id: 'o1',
        status: 'completed',
        created_at: '2026-10-17T04:30:00.000Z',
        departure_time: '2026-10-17T04:30:00.000Z',
      },
    ],
    profiles: [{ created_at: '2026-10-17T04:30:00.000Z' }],
    requests: [{ ride_id: 'r1', created_at: '2026-10-17T04:30:00.000Z' }],
    days: 1,
    now: new Date('2026-10-17T04:30:00.000Z'),
  });
  assert.equal(result.series.at(-1).rides, 1);
  assert.equal(result.series.at(-1).bookings, 1);
  assert.equal(result.series.at(-1).users, 1);
  assert.equal(result.orgBars[0].bookings, 1);
});
