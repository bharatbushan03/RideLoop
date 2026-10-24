import { aggregateGreenImpact, calculateGreenImpact, GREEN_METHODOLOGY_VERSION } from './impact.js';

async function unwrap(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function ensureImpactRecords(supabase, rides) {
  const completed = (rides ?? []).filter(
    (ride) => ride?.status === 'completed' && ride?.id && ride?.organization_id,
  );
  if (completed.length === 0) return [];
  const rideIds = completed.map((ride) => ride.id);
  const requests = await unwrap(
    supabase.from('ride_requests').select('ride_id, rider_id').in('ride_id', rideIds).eq('status', 'accepted'),
  );
  const passengers = new Map();
  for (const request of requests) {
    passengers.set(request.ride_id, (passengers.get(request.ride_id) ?? 0) + 1);
  }
  const rows = completed.flatMap((ride) => {
    const impact = calculateGreenImpact({
      ride,
      acceptedPassengers: passengers.get(ride.id) ?? 0,
    });
    if (!impact) return [];
    return [
      {
        ride_id: ride.id,
        organization_id: ride.organization_id,
        methodology_version: impact.methodologyVersion,
        distance_km: impact.distanceKm,
        distance_source: impact.distanceSource,
        passenger_count: impact.passengerCount,
        passenger_km: impact.passengerKm,
        vehicle_trips_avoided: impact.vehicleTripsAvoided,
        gross_fuel_saved_litres: impact.grossFuelSavedLitres,
        detour_fuel_litres: impact.detourFuelLitres,
        net_fuel_saved_litres: impact.netFuelSavedLitres,
        gross_avoided_co2e_kg: impact.grossAvoidedCo2eKg,
        detour_co2e_kg: impact.detourCo2eKg,
        net_avoided_co2e_kg: impact.netAvoidedCo2eKg,
        uncertainty: impact.uncertainty,
        assumptions: impact.assumptions,
      },
    ];
  });
  if (rows.length === 0) return [];
  return unwrap(
    supabase
      .from('green_impact_records')
      .upsert(rows, { onConflict: 'ride_id' })
      .select('*'),
  );
}

export async function impactSummaryForRides(supabase, rides) {
  const records = await ensureImpactRecords(supabase, rides);
  return {
    methodologyVersion: GREEN_METHODOLOGY_VERSION,
    labels: {
      fuel: 'Estimated fuel saved',
      co2e: 'Estimated CO2e avoided',
      uncertainty: 'Estimate; not direct measurement',
    },
    ...aggregateGreenImpact(records),
  };
}

export { unwrap as unwrapImpactQuery };
