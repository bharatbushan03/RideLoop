import assert from 'node:assert/strict';
import test from 'node:test';

import { hardEligibility, rankMatches, scoreMatch } from './matching.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';

function ride(overrides = {}) {
  return {
    id: 'ride-1',
    driver_id: 'driver-1',
    organization_id: ORG_A,
    status: 'active',
    seats_available: 2,
    direction: 'to_miet',
    start_lat: 30,
    start_lng: 75,
    end_lat: 30.1,
    end_lng: 75.1,
    departure_time: '2026-12-01T10:00:00.000Z',
    is_free: true,
    ...overrides,
  };
}

const request = {
  organizationConfig: { allowed_vehicle_categories: ['car'] },
  organizationId: ORG_A,
  direction: 'to_miet',
  startLat: 30,
  startLng: 75,
  endLat: 30.1,
  endLng: 75.1,
  startRadiusKm: 20,
  endRadiusKm: 20,
  departureFrom: '2026-12-01T09:30:00.000Z',
  flexibilityMinutes: 60,
  verifiedOnly: true,
};

const driver = { identity_verified: true, rating_avg: 5, rating_count: 10, account_status: 'active' };

test('matching keeps tenant and hard eligibility outside the score', () => {
  assert.equal(hardEligibility({ request, ride: ride({ organization_id: ORG_B }), driver, organizationId: ORG_A }).ok, false);
  assert.equal(hardEligibility({ request, ride: ride({ direction: 'from_miet' }), driver, organizationId: ORG_A }).reason, 'direction');
  assert.equal(hardEligibility({ request, ride: ride({ seats_available: 0 }), driver, organizationId: ORG_A }).reason, 'seats');
  assert.equal(hardEligibility({ request, ride: ride({ vehicle_category: 'motorcycle' }), driver, organizationId: ORG_A }).reason, 'vehicle_category');
});

test('compatible routes produce explanations and a bounded score', () => {
  const result = scoreMatch({ request, ride: ride(), driver, organizationId: ORG_A, now: new Date('2026-11-01T00:00:00.000Z') });
  assert.ok(result);
  assert.ok(result.score > 0.8);
  assert.equal(result.modelVersion, 'deterministic-explainable-v1');
  assert.ok(result.reasons.some((reason) => /direction/i.test(reason)));
  assert.ok(result.estimatedDetourKm >= 0);
});

test('ranking prefers the closer compatible candidate and excludes unavailable rides', () => {
  const rows = rankMatches({
    request,
    rides: [
      ride({ id: 'near', start_lat: 30, start_lng: 75, end_lat: 30.1, end_lng: 75.1 }),
      ride({ id: 'far', start_lat: 30.15, start_lng: 75.15, end_lat: 30.25, end_lng: 75.25 }),
      ride({ id: 'full', seats_available: 0 }),
    ],
    drivers: new Map([
      ['driver-1', driver],
      ['driver-2', driver],
      ['driver-3', driver],
    ]),
    organizationId: ORG_A,
    now: new Date('2026-11-01T00:00:00.000Z'),
  });
  assert.deepEqual(rows.map((row) => row.ride.id), ['near', 'far']);
});
