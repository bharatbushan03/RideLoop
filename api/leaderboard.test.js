import assert from 'node:assert/strict';
import test from 'node:test';

import { buildLeaderboard, PETROL_INR_PER_LITRE } from './leaderboard.js';

const rides = [
  { id: 'ride-a', driver_id: 'driver-a', organization_id: 'org-a', status: 'completed' },
  { id: 'ride-b', driver_id: 'driver-a', organization_id: 'org-a', status: 'active' },
  { id: 'ride-c', driver_id: 'driver-b', organization_id: 'org-b', status: 'completed' },
  { id: 'ride-d', driver_id: 'driver-b', organization_id: 'org-b', status: 'cancelled' },
];

const impacts = [
  { ride_id: 'ride-a', net_fuel_saved_litres: 2, net_avoided_co2e_kg: 4 },
  { ride_id: 'ride-c', net_fuel_saved_litres: 5, net_avoided_co2e_kg: 1 },
];

const profiles = [
  { id: 'driver-a', full_name: 'Asha', rating_avg: 4.5, rating_count: 2 },
  { id: 'driver-b', full_name: 'Bela', rating_avg: 5, rating_count: 1 },
];

const organizations = [
  { id: 'org-a', name: 'North' },
  { id: 'org-b', name: 'South' },
];

test('platform leaderboard ranks organizations and drivers without cancelled rides', () => {
  const board = buildLeaderboard({ rides, impacts, profiles, organizations, sort: 'fuel' });

  assert.equal(board.organizations[0].name, 'South');
  assert.equal(board.organizations[0].netFuelSavedLitres, 5);
  assert.equal(board.organizations[0].ridesOffered, 1);
  assert.equal(board.commuters[0].name, 'Bela');
  assert.equal(board.commuters[1].ridesOffered, 2);
  assert.equal(board.commuters[1].costSavedInr, 2 * PETROL_INR_PER_LITRE);
  assert.equal(board.summary.ridesOffered, 3);
});

test('an organization scope hides other organizations and their drivers', () => {
  const board = buildLeaderboard({
    rides,
    impacts,
    profiles,
    organizations,
    sort: 'rides',
    organizationId: 'org-a',
  });

  assert.deepEqual(board.organizations, []);
  assert.deepEqual(
    board.commuters.map((row) => row.name),
    ['Asha'],
  );
  assert.equal(board.commuters[0].rank, 1);
  assert.equal(board.summary.ridesOffered, 2);
});

test('drivers and organizations without ratings report zero', () => {
  const board = buildLeaderboard({
    rides: [
      { id: 'ride-z', driver_id: 'driver-z', organization_id: 'org-z', status: 'active' },
    ],
    impacts: [],
    profiles: [{ id: 'driver-z', full_name: 'Zero Rating', rating_avg: 0, rating_count: 0 }],
    organizations: [{ id: 'org-z', name: 'No Ratings Org' }],
  });

  assert.equal(board.commuters[0].ratingAvg, 0);
  assert.equal(board.commuters[0].ratingCount, 0);
  assert.equal(board.organizations[0].ratingAvg, 0);
  assert.equal(board.organizations[0].ratingCount, 0);
});
