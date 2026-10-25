import test from 'node:test';
import assert from 'node:assert/strict';

import { validateLocationInput } from './realtime.js';
import {
  evaluatePickupProximity,
  haversineDistanceMeters,
  isQualifyingLocationSample,
} from './geofence.js';

test('location validation rejects forged or malformed samples', () => {
  assert.equal(validateLocationInput({ latitude: 91 }).error, 'Latitude is invalid.');
  assert.equal(
    validateLocationInput({
      latitude: 20,
      longitude: 74,
      accuracyM: 20,
      recordedAt: new Date().toISOString(),
      sequenceNo: 1,
    }).value.latitude,
    20,
  );
});

test('haversine distance stays in metres for geofence thresholds', () => {
  const distance = haversineDistanceMeters(
    { latitude: 0, longitude: 0 },
    { latitude: 0, longitude: 0.001 },
  );
  assert.ok(distance > 100 && distance < 120);
});

test('stale or inaccurate GPS samples do not qualify for arrival', () => {
  const now = Date.parse('2026-10-26T12:00:00.000Z');
  assert.equal(
    isQualifyingLocationSample({
      accuracyM: 30,
      recordedAt: '2026-10-26T11:57:00.000Z',
      now,
      maxAccuracyM: 100,
      staleSeconds: 90,
    }),
    false,
  );
  assert.equal(
    isQualifyingLocationSample({
      accuracyM: 101,
      recordedAt: '2026-10-26T11:59:30.000Z',
      now,
      maxAccuracyM: 100,
      staleSeconds: 90,
    }),
    false,
  );
});

test('arrival requires consecutive qualifying samples and hysteresis', () => {
  const first = evaluatePickupProximity({
    status: 'scheduled',
    distanceM: 40,
    consecutiveSamples: 0,
  });
  assert.equal(first.status, 'approaching');
  assert.equal(first.arrived, false);

  const second = evaluatePickupProximity({
    status: first.status,
    distanceM: 42,
    consecutiveSamples: 1,
  });
  assert.equal(second.status, 'arrived');
  assert.equal(second.arrived, true);

  const leftZone = evaluatePickupProximity({
    status: 'approaching',
    distanceM: 220,
    consecutiveSamples: 1,
  });
  assert.equal(leftZone.status, 'scheduled');
});
