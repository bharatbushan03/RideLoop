export const GREEN_METHODOLOGY_VERSION = 'greencommute-baseline-2026-01';

// These are intentionally configurable methodology defaults, not measured fuel
// consumption or a claim of legal/regulatory compliance. Organizations should
// replace them with an approved local factor set before publishing production
// claims.
export const DEFAULT_GREEN_FACTORS = Object.freeze({
  car: { fuelType: 'petrol', litresPerKm: 0.075, co2eKgPerLitre: 2.31 },
  motorcycle: { fuelType: 'petrol', litresPerKm: 0.035, co2eKgPerLitre: 2.31 },
  scooter: { fuelType: 'petrol', litresPerKm: 0.032, co2eKgPerLitre: 2.31 },
  soloBaseline: { fuelType: 'petrol', litresPerKm: 0.075, co2eKgPerLitre: 2.31 },
});

function numberOr(value, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function factorFor(category, factors) {
  return factors?.[category] ?? factors?.car ?? DEFAULT_GREEN_FACTORS.car;
}

export function routeDistanceKm(ride) {
  const explicit = numberOr(ride?.estimated_distance_km, null);
  if (explicit != null && explicit > 0) return { value: explicit, source: 'directions' };

  const lat1 = numberOr(ride?.start_lat, null);
  const lng1 = numberOr(ride?.start_lng, null);
  const lat2 = numberOr(ride?.end_lat, null);
  const lng2 = numberOr(ride?.end_lng, null);
  if ([lat1, lng1, lat2, lng2].some((value) => value == null)) return null;
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const root =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2;
  return { value: 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(root))), source: 'haversine' };
}

export function calculateGreenImpact({ ride, acceptedPassengers = 0, factors = DEFAULT_GREEN_FACTORS }) {
  if (!ride || ride.status !== 'completed' || acceptedPassengers < 1) return null;
  const distance = routeDistanceKm(ride);
  if (!distance || distance.value <= 0) return null;

  const category = ride.vehicle_category || 'car';
  const vehicleFactor = factorFor(category, factors);
  const soloFactor = factors?.soloBaseline ?? DEFAULT_GREEN_FACTORS.soloBaseline;
  const detourKm = Math.max(0, numberOr(ride.estimated_detour_km, 0));
  const grossFuelLitres = acceptedPassengers * distance.value * soloFactor.litresPerKm;
  const detourFuelLitres = detourKm * vehicleFactor.litresPerKm;
  const grossCo2eKg = grossFuelLitres * soloFactor.co2eKgPerLitre;
  const detourCo2eKg = detourFuelLitres * vehicleFactor.co2eKgPerLitre;
  const netCo2eKg = Math.max(0, grossCo2eKg - detourCo2eKg);
  const grossFuelSavedLitres = grossFuelLitres;
  const netFuelSavedLitres = Math.max(0, grossFuelLitres - detourFuelLitres);

  return {
    rideId: ride.id,
    methodologyVersion: GREEN_METHODOLOGY_VERSION,
    distanceKm: Math.round(distance.value * 100) / 100,
    distanceSource: distance.source,
    passengerCount: acceptedPassengers,
    passengerKm: Math.round(distance.value * acceptedPassengers * 100) / 100,
    vehicleTripsAvoided: acceptedPassengers,
    grossFuelSavedLitres: Math.round(grossFuelSavedLitres * 1000) / 1000,
    detourFuelLitres: Math.round(detourFuelLitres * 1000) / 1000,
    netFuelSavedLitres: Math.round(netFuelSavedLitres * 1000) / 1000,
    grossAvoidedCo2eKg: Math.round(grossCo2eKg * 1000) / 1000,
    detourCo2eKg: Math.round(detourCo2eKg * 1000) / 1000,
    netAvoidedCo2eKg: Math.round(netCo2eKg * 1000) / 1000,
    uncertainty: distance.source === 'directions' ? 'medium' : 'high',
    assumptions: {
      baseline: 'One otherwise separate solo vehicle journey per accepted passenger.',
      directMeasurement: false,
      cancelledOrIncompleteTripsExcluded: true,
      detour: detourKm > 0 ? 'Ride record estimate' : 'No detour evidence recorded.',
      factorSource: 'Organization-configurable factor set; operator review required.',
    },
  };
}

export function aggregateGreenImpact(rows = []) {
  const unique = new Map();
  for (const row of rows) {
    if (!row?.ride_id || unique.has(row.ride_id)) continue;
    unique.set(row.ride_id, row);
  }
  const values = [...unique.values()];
  return {
    trips: values.length,
    passengerKm: values.reduce((sum, row) => sum + numberOr(row.passenger_km), 0),
    vehicleTripsAvoided: values.reduce((sum, row) => sum + numberOr(row.vehicle_trips_avoided), 0),
    grossFuelSavedLitres: values.reduce((sum, row) => sum + numberOr(row.gross_fuel_saved_litres), 0),
    detourFuelLitres: values.reduce((sum, row) => sum + numberOr(row.detour_fuel_litres), 0),
    netFuelSavedLitres: values.reduce((sum, row) => sum + numberOr(row.net_fuel_saved_litres), 0),
    grossAvoidedCo2eKg: values.reduce((sum, row) => sum + numberOr(row.gross_avoided_co2e_kg), 0),
    detourCo2eKg: values.reduce((sum, row) => sum + numberOr(row.detour_co2e_kg), 0),
    netAvoidedCo2eKg: values.reduce((sum, row) => sum + numberOr(row.net_avoided_co2e_kg), 0),
    estimated: true,
    methodologyVersions: [...new Set(values.map((row) => row.methodology_version).filter(Boolean))],
  };
}
