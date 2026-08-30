import type { SelectedLocation } from '@/types/location';
import { haversineDistanceMeters, formatDistance } from '@/utils/route';
import type { RideCostResult } from '@/types/rides';

interface CarCostProfile {
  baseCost: number;
  avgRating: number | null;
}

interface SimulatedVehicleData {
  [make: string]: { baseCost: number; avgRating: number | null };
}

const VEHICLE_COST_PROFILES: Record<string, CarCostProfile> = {
  small: { baseCost: 4, avgRating: 4.5 },
  economy: { baseCost: 6, avgRating: 4.3 },
  compact_sedan: { baseCost: 6.5, avgRating: 4.4 },
  midsize: { baseCost: 7, avgRating: 4.4 },
  midsize_suv: { baseCost: 8, avgRating: 4.3 },
  large: { baseCost: 9, avgRating: 4.2 },
  suv: { baseCost: 11, avgRating: 4.5 },
  luxury: { baseCost: 15, avgRating: 4.8 },
  minivan: { baseCost: 10, avgRating: 4.3 },
  truck: { baseCost: 13, avgRating: 4.4 },
};

const DEFAULT_COST_PER_KM = 8;

async function analyzeVehicleMake(make: string | null): Promise<number> {
  if (!make || typeof make !== 'string') {
    return DEFAULT_COST_PER_KM;
  }

  const normalizedMake = make.toLowerCase().trim();
  const vehicleProfile = Object.keys(VEHICLE_COST_PROFILES).reduce(
    (found, name) => normalizedMake.includes(name) ? name : found,
    Object.keys(VEHICLE_COST_PROFILES)[0],
  );

  return VEHICLE_COST_PROFILES[vehicleProfile]?.baseCost || DEFAULT_COST_PER_KM;
}

async function calculateVehicleEfficiency(
  _distanceKm: number,
  driverId: string,
): Promise<{ avgCostPerKm: number; ratingMultiplier: number }> {
  try {
    const supabase = (await import('@/lib/supabase')).getSupabaseClient();

    const recentRides = await supabase
      .from('rides')
      .select('price_per_km, driver_id')
      .eq('driver_id', driverId)
      .eq('status', 'completed')
      .gt('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
      .limit(10);

    if (!recentRides.data || recentRides.data.length === 0) {
      const baseCost = await analyzeVehicleMake(null);
      const ratingMultiplier = 1;

      return { avgCostPerKm: baseCost, ratingMultiplier };
    }

    const successfulRides = recentRides.data.filter(
      (ride): ride is { price_per_km: number } => ride.price_per_km !== null,
    );

    if (successfulRides.length === 0) {
      return { avgCostPerKm: await analyzeVehicleMake(null), ratingMultiplier: 1 };
    }

    const totalRevenue = successfulRides.reduce((sum, ride) => sum + ride.price_per_km, 0);
    const avgCostPerKm = totalRevenue / successfulRides.length;

    const driverRating = await supabase
      .from('profiles')
      .select('rating_avg')
      .eq('id', driverId)
      .maybeSingle();

    const ratingMultiplier = driverRating?.data?.rating_avg
      ? Math.max(0.9, driverRating.data.rating_avg / 5 + 0.4)
      : 1;

    return { avgCostPerKm, ratingMultiplier };
  } catch (error) {
    console.error('Error calculating vehicle efficiency:', error);
    return { avgCostPerKm: DEFAULT_COST_PER_KM, ratingMultiplier: 1 };
  }
}

export async function calculateDriverRideCost(
  start: SelectedLocation,
  end: SelectedLocation,
  driverId: string,
  precomputedDistanceKm?: number,
): Promise<RideCostResult> {
  const isDistancePrecomputed = precomputedDistanceKm !== undefined;
  const distanceMeters = isDistancePrecomputed
    ? precomputedDistanceKm * 1000
    : haversineDistanceMeters(start, end);
  const tripDistanceKm = distanceMeters / 1000;

  const estimatedDurationSeconds = isDistancePrecomputed
    ? (tripDistanceKm / 40) * 3600
    : null;

  const supabase = (await import('@/lib/supabase')).getSupabaseClient();
  const profiles = await supabase
    .from('profiles')
    .select('*')
    .eq('id', driverId)
    .maybeSingle();

  if (!profiles) {
    const baseCost = await analyzeVehicleMake(null);
    const averageCostPerKm = baseCost;

    return {
      distanceMeters,
      distanceKm: tripDistanceKm,
      distanceLabel: `~${formatDistance(distanceMeters)}`,
      vehicleMake: null,
      vehicleModel: null,
      vehiclePlate: null,
      baseCostPerKm: baseCost,
      averageDriverCostPerKm: averageCostPerKm,
      estimatedDriverRevenue: parseFloat((averageCostPerKm * tripDistanceKm).toFixed(2)),
      efficiencyScore: calcEfficiencyScore(averageCostPerKm, baseCost),
      durationSeconds: estimatedDurationSeconds,
    };
  }

  const driverProfile = profiles;

  const baseCost = await analyzeVehicleMake(driverProfile.vehicle_make);
  const { ratingMultiplier } = await calculateVehicleEfficiency(
    tripDistanceKm,
    driverId,
  );

  const averageCostPerKm = baseCost * ratingMultiplier;

  return {
    distanceMeters,
    distanceKm: tripDistanceKm,
    distanceLabel: `~${formatDistance(distanceMeters)}`,
    vehicleMake: driverProfile.vehicle_make,
    vehicleModel: driverProfile.vehicle_model,
    vehiclePlate: driverProfile.vehicle_plate,
    baseCostPerKm: baseCost,
    averageDriverCostPerKm: averageCostPerKm,
    estimatedDriverRevenue: parseFloat((averageCostPerKm * tripDistanceKm).toFixed(2)),
    efficiencyScore: calcEfficiencyScore(averageCostPerKm, baseCost),
    durationSeconds: estimatedDurationSeconds,
  };
}

function calcEfficiencyScore(avgCostPerKm: number, baseCost: number): number {
  const ratio = avgCostPerKm / baseCost;
  return Math.max(1, Math.min(10, 5 + (ratio - 1) * 10));
}

export function formatCostPerKm(costPerKm: number): string {
  return `₹${costPerKm.toFixed(2)}/km`;
}

export function formatEstimationCost(revenue: number): string {
  return `₹${revenue.toFixed(2)}`;
}

export function formatEstimatedDuration(seconds: number): string {
  if (!seconds) {
    return 'Calculating...';
  }
  const hours = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  if (hours === 0) {
    return `${mins} min`;
  }
  return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
}