import { supabase } from '@/lib/supabase';
import { trackEvent } from '@/services/analytics';
import type { AppNotification, Ride, RideRequest, SearchRideRow } from '@/types/database';
import type {
  AcceptedPassenger,
  CreateRideInput,
  DriverRequestItem,
  DrivingRideItem,
  RequestedRideItem,
  RideContact,
  RideCostResult,
  RideDriverSummary,
  RideListItem,
  RideSearchFilters,
  RideSearchResult,
  UpcomingRide,
  UpdateRideInput,
} from '@/types/rides';
import { assertValidRideInput } from '@/utils/ride-validation';
import { calculateDriverRideCost } from './cost-algorithm';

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

/**
 * Searches active rides server-side via the search_rides RPC: radius matching
 * around start + destination, departure time window, seats, and verified
 * drivers only. Match distances are straight-line approximations.
 */
export async function searchAvailableRides(
  filters: RideSearchFilters,
): Promise<RideSearchResult[]> {
  const { data, error } = await supabase.rpc('search_rides', {
    p_start_lat: filters.startLat,
    p_start_lng: filters.startLng,
    p_end_lat: filters.endLat,
    p_end_lng: filters.endLng,
    p_start_radius_km: filters.startRadiusKm,
    p_end_radius_km: filters.endRadiusKm,
    p_departure_from: filters.departureFrom,
    p_departure_to: filters.departureTo,
    p_verified_driver_only: true,
    p_sort: filters.sortBy,
  });

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as SearchRideRow[];
  const drivers = await fetchDriverSummaries(rows.map((row) => row.driver_id));

  trackEvent('ride_search', { resultCount: rows.length });

  return rows.map((row) => {
    const { match_start_km, match_end_km, match_score, ...ride } = row;
    return {
      ...ride,
      driver: drivers.get(ride.driver_id) ?? null,
      match: {
        startKm: match_start_km,
        endKm: match_end_km,
        score: match_score,
      },
    };
  });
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

/**
 * Rides the user drives (any status) with their ACCEPTED passengers attached
 * (public summaries only — contact details live behind reveal_ride_contact).
 */
export async function fetchDrivingRideItems(userId: string): Promise<DrivingRideItem[]> {
  const { data, error } = await supabase
    .from('rides')
    .select('*')
    .eq('driver_id', userId)
    .order('departure_time', { ascending: false });

  if (error) {
    throw error;
  }

  const rides = (data ?? []) as Ride[];
  if (rides.length === 0) {
    return [];
  }

  const rideIds = rides.map((ride) => ride.id);
  const { data: accepted, error: acceptedError } = await supabase
    .from('ride_requests')
    .select('id, ride_id, rider_id')
    .in('ride_id', rideIds)
    .eq('status', 'accepted');

  if (acceptedError) {
    throw acceptedError;
  }

  const acceptedRows = (accepted ?? []) as { id: string; ride_id: string; rider_id: string }[];
  const riders = await fetchDriverSummaries(acceptedRows.map((row) => row.rider_id));
  const drivers = await fetchDriverSummaries(rides.map((ride) => ride.driver_id));

  const passengersByRide = new Map<string, AcceptedPassenger[]>();
  for (const row of acceptedRows) {
    const summary = riders.get(row.rider_id);
    if (!summary) {
      continue;
    }
    const list = passengersByRide.get(row.ride_id) ?? [];
    list.push({ ...summary, requestId: row.id });
    passengersByRide.set(row.ride_id, list);
  }

  return rides.map((ride) => ({
    ...ride,
    driver: drivers.get(ride.driver_id) ?? null,
    passengers: passengersByRide.get(ride.id) ?? [],
  }));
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
  assertValidRideInput(input);

  const location = {
    placeId: '',
    label: '',
    source: 'user',
    location: { latitude: input.startLat, longitude: input.startLng }
  } as any;

  const locationEnd = {
    placeId: '',
    label: '',
    source: 'user',
    location: { latitude: input.endLat, longitude: input.endLng }
  } as any;

  const rideCostResult = await calculateDriverRideCost(
    location,
    locationEnd,
    userId,
    null
  );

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
      price_per_km: input.isFree ? null : (input.pricePerKm ?? null),
      status: 'active',
      vehicle_make: rideCostResult.vehicleMake,
      vehicle_model: rideCostResult.vehicleModel,
      vehicle_plate: rideCostResult.vehiclePlate,
      avg_distance_km: parseFloat(rideCostResult.distanceKm.toFixed(2)),
      efficiency_score: rideCostResult.efficiencyScore,
      distance_routing_method: 'haversine',
      duration_seconds: rideCostResult.durationSeconds,
      cost_per_km: !input.isFree && !input.pricePerKm ? parseFloat(rideCostResult.averageDriverCostPerKm.toFixed(2)) : null,
      estimated_revenue: !input.isFree && !input.pricePerKm ? rideCostResult.estimatedDriverRevenue : null,
      rating_multiplier: rideCostResult.efficiencyScore,
    })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  const ride = data as Ride;
  trackEvent('ride_posted', { seats: input.seatsAvailable, isFree: input.isFree });
  return ride;
}

/**
 * Edits an active ride the user owns. Ownership and active status are enforced
 * both client-side and by RLS (rides_update_own) + the publish-validation trigger.
 */
export async function updateRide(
  userId: string,
  rideId: string,
  input: UpdateRideInput,
): Promise<Ride> {
  assertValidRideInput(input);

  const location = {
    placeId: '',
    label: '',
    source: 'user',
    location: { latitude: input.startLat, longitude: input.startLng }
  } as any;

  const locationEnd = {
    placeId: '',
    label: '',
    source: 'user',
    location: { latitude: input.endLat, longitude: input.endLng }
  } as any;

  const rideCostResult = await calculateDriverRideCost(
    location,
    locationEnd,
    userId,
    null
  );

  const { data, error } = await supabase
    .from('rides')
    .update({
      start_lat: input.startLat,
      start_lng: input.startLng,
      start_label: input.startLabel.trim(),
      end_lat: input.endLat,
      end_lng: input.endLng,
      end_label: input.endLabel.trim(),
      departure_time: input.departureTime,
      seats_available: input.seatsAvailable,
      is_free: input.isFree,
      price_per_km: input.isFree ? null : (input.pricePerKm ?? null),
      vehicle_make: rideCostResult.vehicleMake,
      vehicle_model: rideCostResult.vehicleModel,
      vehicle_plate: rideCostResult.vehiclePlate,
      avg_distance_km: parseFloat(rideCostResult.distanceKm.toFixed(2)),
      efficiency_score: rideCostResult.efficiencyScore,
      distance_routing_method: 'haversine',
      duration_seconds: rideCostResult.durationSeconds,
      cost_per_km: !input.isFree && !input.pricePerKm ? parseFloat(rideCostResult.averageDriverCostPerKm.toFixed(2)) : null,
      estimated_revenue: !input.isFree && !input.pricePerKm ? rideCostResult.estimatedDriverRevenue : null,
      rating_multiplier: rideCostResult.efficiencyScore,
    })
    .eq('id', rideId)
    .eq('driver_id', userId)
    .eq('status', 'active')
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data as Ride;
}

/**
 * Creates a pending seat request via the request_ride RPC. All rules (active
 * ride, seats available, not own ride, no duplicate active request) are
 * enforced atomically server-side.
 */
export async function requestRide(rideId: string): Promise<RideRequest> {
  const { data, error } = await supabase.rpc('request_ride', { p_ride_id: rideId });
  if (error) {
    throw error;
  }
  trackEvent('ride_request_created');
  return data as RideRequest;
}

/**
 * Driver accepts or rejects a pending seat request via the respond_ride_request
 * RPC. Acceptance reserves a seat atomically (fails when the ride is full) and
 * notifies the rider.
 */
export async function respondToRideRequest(
  requestId: string,
  decision: 'accepted' | 'rejected',
): Promise<RideRequest> {
  const { data, error } = await supabase.rpc('respond_ride_request', {
    p_request_id: requestId,
    p_decision: decision,
  });
  if (error) {
    throw error;
  }
  trackEvent(decision === 'accepted' ? 'ride_request_accepted' : 'ride_request_rejected');
  return data as RideRequest;
}

/**
 * Incoming requests on rides the user drives (RLS restricts to driver + rider
 * participants; we keep rider-side rows out by filtering on the ride driver).
 */
export async function fetchDriverRequests(userId: string): Promise<DriverRequestItem[]> {
  const { data, error } = await supabase
    .from('ride_requests')
    .select('*, ride:rides(*)')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as (RideRequest & { ride: Ride | null })[];
  const driverRows = rows.filter((row) => row.ride?.driver_id === userId);

  const riderIds = driverRows.map((row) => row.rider_id).filter(Boolean) as string[];
  const riders = await fetchDriverSummaries(riderIds);

  return driverRows
    .filter((row): row is RideRequest & { ride: Ride } => row.ride != null)
    .map((row) => ({
      ...row,
      ride: row.ride,
      rider: riders.get(row.rider_id) ?? null,
    }));
}

export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from('app_notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw error;
  }

  return (data ?? []) as AppNotification[];
}

export async function markNotificationsRead(userId: string): Promise<void> {
  const { error } = await supabase
    .from('app_notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);

  if (error) {
    throw error;
  }
}

/**
 * Rider cancels their own pending/accepted request via the cancel_ride_request
 * RPC (seat restored on accept-cancel, driver notified).
 */
export async function cancelRideRequest(requestId: string): Promise<RideRequest> {
  const { data, error } = await supabase.rpc('cancel_ride_request', { p_request_id: requestId });
  if (error) {
    throw error;
  }
  return data as RideRequest;
}

/**
 * Driver cancels their active ride via the cancel_ride RPC. All pending and
 * accepted requests are voided and the affected riders are notified.
 */
export async function cancelRide(rideId: string): Promise<Ride> {
  const { data, error } = await supabase.rpc('cancel_ride', { p_ride_id: rideId });
  if (error) {
    throw error;
  }
  trackEvent('ride_cancelled', { cancelledBy: 'driver' });
  return data as Ride;
}

/**
 * Driver starts their active ride, changing status from 'active' to 'in_progress'.
 * All rules (own ride only, active status) enforced server-side.
 */
export async function startRide(rideId: string): Promise<Ride> {
  const { data, error } = await supabase.rpc('start_ride', { p_ride_id: rideId });
  if (error) {
    throw error;
  }
  return data as Ride;
}

/**
 * Driver marks an in-progress ride completed. All rules (own ride only,
 * in-progress status) enforced server-side. Fires rides_notify_status_change
 * trigger which notifies accepted riders (ride_completed + rating_reminder)
 * and the driver (rating_reminder).
 */
export async function completeRide(rideId: string): Promise<Ride> {
  const { data, error } = await supabase.rpc('complete_ride', { p_ride_id: rideId });
  if (error) {
    throw error;
  }
  trackEvent('ride_completed');
  return data as Ride;
}

/**
 * Reveals a counterpart's phone/email via reveal_ride_contact. Returns null
 * unless the caller has an ACCEPTED request on the ride (pilot safety policy:
 * contact details are never in list queries — this is an explicit, on-demand
 * call only).
 */
export async function revealRideContact(
  rideId: string,
  riderId?: string,
): Promise<RideContact | null> {
  const { data, error } = await supabase.rpc('reveal_ride_contact', {
    p_ride_id: rideId,
    p_rider_id: riderId ?? null,
  });
  if (error) {
    throw error;
  }
  const rows = (data ?? []) as RideContact[];
  return rows[0] ?? null;
}
