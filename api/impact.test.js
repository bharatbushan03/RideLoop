import assert from 'node:assert/strict';
import test from 'node:test';

import { aggregateGreenImpact, calculateGreenImpact } from './impact.js';

const ride = {
  id: 'ride-1',
  status: 'completed',
  start_lat: 30,
  start_lng: 75,
  end_lat: 30.1,
  end_lng: 75.1,
  vehicle_category: 'car',
};

test('green impact excludes incomplete or solo rides', () => {
  assert.equal(calculateGreenImpact({ ride: { ...ride, status: 'cancelled' }, acceptedPassengers: 2 }), null);
  assert.equal(calculateGreenImpact({ ride, acceptedPassengers: 0 }), null);
});

test('green impact separates gross, detour, and net estimates', () => {
  const result = calculateGreenImpact({ ride: { ...ride, estimated_detour_km: 1 }, acceptedPassengers: 2 });
  assert.ok(result);
  assert.equal(result.assumptions.directMeasurement, false);
  assert.ok(result.grossAvoidedCo2eKg > result.netAvoidedCo2eKg);
  assert.ok(result.detourCo2eKg > 0);
  assert.equal(result.vehicleTripsAvoided, 2);
});

test('green aggregates deduplicate retries by ride id', () => {
  const rows = [
    { ride_id: 'ride-1', passenger_km: 10, net_avoided_co2e_kg: 2 },
    { ride_id: 'ride-1', passenger_km: 10, net_avoided_co2e_kg: 2 },
    { ride_id: 'ride-2', passenger_km: 5, net_avoided_co2e_kg: 1 },
  ];
  const result = aggregateGreenImpact(rows);
  assert.equal(result.trips, 2);
  assert.equal(result.passengerKm, 15);
  assert.equal(result.netAvoidedCo2eKg, 3);
});
