import assert from 'node:assert/strict';
import test from 'node:test';

import {
  coldStartLearningModel,
  hardEligibility,
  rankMatches,
  scoreMatch,
  trainLearningModel,
} from './matching.js';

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

const driver = {
  identity_verified: true,
  rating_avg: 5,
  rating_count: 10,
  account_status: 'active',
};

test('matching keeps tenant and hard eligibility outside the score', () => {
  assert.equal(
    hardEligibility({
      request,
      ride: ride({ organization_id: ORG_B }),
      driver,
      organizationId: ORG_A,
    }).ok,
    false,
  );
  assert.equal(
    hardEligibility({
      request,
      ride: ride({ direction: 'from_miet' }),
      driver,
      organizationId: ORG_A,
    }).reason,
    'direction',
  );
  assert.equal(
    hardEligibility({ request, ride: ride({ seats_available: 0 }), driver, organizationId: ORG_A })
      .reason,
    'seats',
  );
  assert.equal(
    hardEligibility({
      request,
      ride: ride({ vehicle_category: 'motorcycle' }),
      driver,
      organizationId: ORG_A,
    }).reason,
    'vehicle_category',
  );
});

test('compatible routes produce explanations and a bounded score', () => {
  const result = scoreMatch({
    request,
    ride: ride(),
    driver,
    organizationId: ORG_A,
    now: new Date('2026-11-01T00:00:00.000Z'),
  });
  assert.ok(result);
  assert.ok(result.score > 0.8);
  assert.equal(result.modelVersion, 'hybrid-learning-to-rank-v2');
  assert.ok(result.reasons.some((reason) => /direction/i.test(reason)));
  assert.ok(result.estimatedDetourKm >= 0);
  assert.equal(result.learningModel.trainingStatus, 'cold_start');
  assert.equal(result.learningBlend, 0);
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
  assert.deepEqual(
    rows.map((row) => row.ride.id),
    ['near', 'far'],
  );
});

test('tenant-scoped RPC rows can be ranked after the organization fallback is applied', () => {
  const result = rankMatches({
    request,
    rides: [ride({ id: 'rpc-row', organization_id: ORG_A })],
    drivers: new Map([['driver-1', driver]]),
    organizationId: ORG_A,
    now: new Date('2026-11-01T00:00:00.000Z'),
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].ride.id, 'rpc-row');
});

test('learned ranking stays cold until feedback is sufficient and then adapts', () => {
  const cold = coldStartLearningModel();
  assert.equal(cold.trained, false);

  const outcomes = Array.from({ length: 10 }, (_, index) => ({
    id: `outcome-${index}`,
    breakdown: {
      features: {
        pickupProximity: index / 10,
        destinationProximity: index / 10,
        departureFit: index / 10,
        routeCompatibility: index / 10,
        routeEfficiency: index / 10,
        preferenceFit: 1,
        reliability: 0.8,
        verification: 1,
        capacity: 0.5,
      },
    },
  }));
  const feedback = outcomes.map((outcome, index) => ({
    outcome_id: outcome.id,
    label: index > 4 ? 'accepted' : 'not_useful',
  }));
  const trained = trainLearningModel(outcomes, feedback);
  assert.equal(trained.trained, true);
  assert.equal(trained.sampleCount, 10);

  const high = scoreMatch({
    request,
    ride: ride(),
    driver,
    organizationId: ORG_A,
    now: new Date('2026-11-01T00:00:00.000Z'),
    model: trained,
  });
  assert.ok(high.learnedProbability >= 0 && high.learnedProbability <= 1);
  assert.ok(high.learningBlend > 0);
});
