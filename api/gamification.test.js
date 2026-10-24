import assert from 'node:assert/strict';
import test from 'node:test';

import { leaderboardRows, pointEventForCompletedRide, qualifyingParticipants } from './gamification.js';

test('points require a completed shared ride and are idempotent per participant key', () => {
  assert.deepEqual(qualifyingParticipants({ driverId: 'driver', acceptedRiderIds: [], rideStatus: 'completed' }), ['driver']);
  const events = pointEventForCompletedRide({ rideId: 'ride-1', organizationId: 'org-1', driverId: 'driver', acceptedRiderIds: ['rider', 'rider'] });
  assert.equal(events.length, 2);
  assert.equal(new Set(events.map((event) => event.idempotencyKey)).size, 2);
  assert.equal(pointEventForCompletedRide({ rideId: 'ride-1', organizationId: 'org-1', driverId: 'driver', acceptedRiderIds: [] }).length, 0);
});

test('leaderboards aggregate points by organization and use stable ranks', () => {
  const rows = leaderboardRows([
    { user_id: 'a', organization_id: 'org', points: 10, display_name: 'A' },
    { user_id: 'a', organization_id: 'org', points: 5, display_name: 'A' },
    { user_id: 'b', organization_id: 'org', points: 20, display_name: 'B' },
    { user_id: 'a', organization_id: 'other', points: 100, display_name: 'A' },
  ], { organizationId: 'org' });
  assert.deepEqual(rows.map((row) => [row.user_id, row.points, row.rank]), [['b', 20, 1], ['a', 15, 2]]);
});
