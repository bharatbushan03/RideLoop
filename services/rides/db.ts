import { supabase } from '@/lib/supabase';
import type { Ride, RideRequest } from '@/types/database';
import type {
  CreateRideInput,
  RequestedRideItem,
  RideDriverSummary,
  RideListItem,
  RideSearchFilters,
  UpcomingRide,
} from '@/types/rides';

async function fetchDriverSummaries(driverIds: string[]): Promise<Map<string, RideDriverSummary>> {
  const uniqueIds = [...new Set(driverIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    return new Map();
  }

  const { data, error } = await supabase
    .from('public_profiles')
    .select('id, full_name, avatar_url, rating_avg, rating_count, identity_verified')
    .in('id', uniqueIds);

  if (error) {
    throw error;
  }

  const map = new Map<string, RideDriverSummary>();
  for (const row of data ?? []) {
    if (row.id) {
      map.set(row.id, row as RideDriverSummary);
    }
  }
  return map;
}

function attachDrivers(rides: Ride[], drivers: Map<string, RideDriverSummary>): RideListItem[] {
  return rides.map((ride) => ({
    ...ride,
    driver: drivers.get(ride.driver_id) ?? null,
  }));
}

export async function searchAvailableRides(filters: RideSearchFilters = {}): Promise<RideListItem[]> {
  const departureFrom = filters.departureFrom ?? new Date().toISOString();

  let query = supabase
    .from('rides')
    .select('*')
    .eq('status', 'active')
    .gte('departure_time', departureFrom)
    .order('departure_time', { ascending: true });

  const destination = filters.destination?.trim();
  if (destination) {
    const pattern = `%${destination.replace(/[%_]/g, '')}%`;
    query = query.or(`end_label.ilike.${pattern},start_label.ilike.${pattern}`);
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }

  const rides = (data ?? []) as Ride[];
  const drivers = await fetchDriverSummaries(rides.map((ride) => ride.driver_id));
  return attachDrivers(rides, drivers);
}

export async function fetchDrivingRides(userId: string): Promise<RideListItem[]> {
  const { data, error } = await supabase
    .from('rides')
    .select('*')
    .eq('driver_id', userId)
    .order('departure_time', { ascending: false });

  if (error) {
    throw error;
  }

  const rides = (data ?? []) as Ride[];
  const drivers = await fetchDriverSummaries(rides.map((ride) => ride.driver_id));
  return attachDrivers(rides, drivers);
}

export async function fetchRequestedRides(userId: string): Promise<RequestedRideItem[]> {
  const { data, error } = await supabase
    .from('ride_requests')
    .select('*, ride:rides(*)')
    .eq('rider_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as (RideRequest & { ride: Ride | null })[];
  const driverIds = rows.map((row) => row.ride?.driver_id).filter(Boolean) as string[];
  const drivers = await fetchDriverSummaries(driverIds);

  return rows
    .filter((row): row is RideRequest & { ride: Ride } => row.ride != null)
    .map((row) => ({
      ...row,
      ride: row.ride,
      driver: drivers.get(row.ride.driver_id) ?? null,
    }));
}

export async function fetchUpcomingRide(userId: string): Promise<UpcomingRide | null> {
  const now = new Date().toISOString();

  const { data: driving, error: drivingError } = await supabase
    .from('rides')
    .select('*')
    .eq('driver_id', userId)
    .eq('status', 'active')
    .gte('departure_time', now)
    .order('departure_time', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (drivingError) {
    throw drivingError;
  }

  const { data: requests, error: requestsError } = await supabase
    .from('ride_requests')
    .select('status, ride:rides(*)')
    .eq('rider_id', userId)
    .in('status', ['pending', 'accepted'])
    .order('created_at', { ascending: false });

  if (requestsError) {
    throw requestsError;
  }

  type RequestRow = { status: RideRequest['status']; ride: Ride | null };
  const riderRows = (requests ?? []) as RequestRow[];
  const upcomingRider = riderRows
    .filter((row): row is { status: RideRequest['status']; ride: Ride } => {
      return row.ride != null && row.ride.status === 'active' && row.ride.departure_time >= now;
    })
    .sort((a, b) => a.ride.departure_time.localeCompare(b.ride.departure_time))[0];

  const drivers = await fetchDriverSummaries(
    [driving?.driver_id, upcomingRider?.ride.driver_id].filter(Boolean) as string[],
  );

  if (driving && upcomingRider) {
    const drivingTime = new Date(driving.departure_time).getTime();
    const riderTime = new Date(upcomingRider.ride.departure_time).getTime();

    if (drivingTime <= riderTime) {
      return {
        role: 'driver',
        ride: { ...driving, driver: drivers.get(driving.driver_id) ?? null },
      };
    }

    return {
      role: 'rider',
      ride: { ...upcomingRider.ride, driver: drivers.get(upcomingRider.ride.driver_id) ?? null },
      requestStatus: upcomingRider.status,
    };
  }

  if (driving) {
    return {
      role: 'driver',
      ride: { ...driving, driver: drivers.get(driving.driver_id) ?? null },
    };
  }

  if (upcomingRider) {
    return {
      role: 'rider',
      ride: { ...upcomingRider.ride, driver: drivers.get(upcomingRider.ride.driver_id) ?? null },
      requestStatus: upcomingRider.status,
    };
  }

  return null;
}

export async function createRide(userId: string, input: CreateRideInput): Promise<Ride> {
  const { data, error } = await supabase
    .from('rides')
    .insert({
      driver_id: userId,
      start_lat: input.startLat,
      start_lng: input.startLng,
      start_label: input.startLabel.trim(),
      end_lat: input.endLat,
      end_lng: input.endLng,
      end_label: input.endLabel.trim(),
      departure_time: input.departureTime,
      seats_available: input.seatsAvailable,
      is_free: input.isFree,
      price_per_km: input.isFree ? null : input.pricePerKm ?? null,
      status: 'active',
    })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data as Ride;
}

export async function requestRide(rideId: string): Promise<RideRequest> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) {
    throw userError;
  }

  const userId = userData.user?.id;
  if (!userId) {
    throw new Error('Not authenticated');
  }

  const { data, error } = await supabase
    .from('ride_requests')
    .insert({
      ride_id: rideId,
      rider_id: userId,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data as RideRequest;
}

export async function cancelRideRequest(requestId: string): Promise<void> {
  const { error } = await supabase
    .from('ride_requests')
    .update({ status: 'cancelled' })
    .eq('id', requestId);

  if (error) {
    throw error;
  }
}

export async function cancelRide(rideId: string): Promise<void> {
  const { error } = await supabase
    .from('rides')
    .update({ status: 'cancelled' })
    .eq('id', rideId);

  if (error) {
    throw error;
  }
}
