import { apiJson } from '@/lib/api';
import { trackEvent } from '@/services/analytics';
import type { AppNotification, Ride, RideRequest } from '@/types/database';
import type {
  AcceptedPassenger,
  CreateRideInput,
  DriverRequestItem,
  DrivingRideItem,
  RequestedRideItem,
  RideContact,
  RideDriverSummary,
  RideListItem,
  RideSearchFilters,
  RideSearchResult,
  MatchFeedbackLabel,
  UpcomingRide,
  UpdateRideInput,
} from '@/types/rides';
import type { RidePickupPoint } from '@/types/live-ride';
import { assertValidRideInput } from '@/utils/ride-validation';

type RowsResponse<T> = { rows: T[] };
type ApiRecord = Record<string, unknown>;

function asRecord(value: unknown): ApiRecord {
  return value && typeof value === 'object' ? (value as ApiRecord) : {};
}

function rowsFrom<T>(response: RowsResponse<T> | T[]): T[] {
  return Array.isArray(response) ? response : response.rows;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeDriver(value: unknown): RideDriverSummary | null {
  const row = asRecord(value);
  if (typeof row.id !== 'string' || !row.id) {
    return null;
  }

  return {
    id: row.id,
    full_name: typeof row.full_name === 'string' ? row.full_name : null,
    avatar_url: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    rating_avg: numberOrNull(row.rating_avg),
    rating_count: numberOrNull(row.rating_count),
    identity_verified: typeof row.identity_verified === 'boolean' ? row.identity_verified : null,
  };
}

function normalizeRideListItem(value: unknown): RideListItem {
  const row = value as Ride & { driver?: unknown };
  return {
    ...row,
    organization_id: row.organization_id ?? null,
    driver: normalizeDriver(row.driver),
  };
}

function normalizeSearchResult(value: unknown): RideSearchResult {
  const row = asRecord(value);
  const { match_start_km, match_end_km, match_score, match: rawMatch, ...ride } = row;
  const match = asRecord(rawMatch);
  const rawScore = match.score ?? match_score;

  return {
    ...(ride as unknown as Ride),
    organization_id:
      typeof ride.organization_id === 'string'
        ? ride.organization_id
        : (ride.organization_id ?? null),
    cost_per_km: numberOrNull(ride.cost_per_km),
    estimated_revenue: numberOrNull(ride.estimated_revenue),
    vehicle_make: typeof ride.vehicle_make === 'string' ? ride.vehicle_make : null,
    vehicle_model: typeof ride.vehicle_model === 'string' ? ride.vehicle_model : null,
    vehicle_plate: typeof ride.vehicle_plate === 'string' ? ride.vehicle_plate : null,
    avg_distance_km: numberOrNull(ride.avg_distance_km),
    efficiency_score: numberOrNull(ride.efficiency_score),
    distance_routing_method:
      typeof ride.distance_routing_method === 'string' ? ride.distance_routing_method : null,
    duration_seconds: numberOrNull(ride.duration_seconds),
    rating_multiplier: numberOrNull(ride.rating_multiplier),
    direction: ride.direction === 'from_miet' ? 'from_miet' : 'to_miet',
    driver: normalizeDriver(ride.driver),
    match: {
      startKm: numberOrNull(match.startKm ?? match_start_km),
      endKm: numberOrNull(match.endKm ?? match_end_km),
      score:
        typeof rawScore === 'number' && Number.isFinite(rawScore)
          ? Math.max(0, Math.min(1, rawMatch ? rawScore : 1 - rawScore))
          : null,
      outcomeId: typeof match.outcomeId === 'string' ? match.outcomeId : null,
      reasons: Array.isArray(match.reasons)
        ? match.reasons.filter((reason): reason is string => typeof reason === 'string')
        : undefined,
      estimatedDetourKm: numberOrNull(match.estimatedDetourKm),
      detourEstimateLabel:
        typeof match.detourEstimateLabel === 'string' ? match.detourEstimateLabel : null,
      modelVersion: typeof match.modelVersion === 'string' ? match.modelVersion : null,
      breakdown:
        match.breakdown && typeof match.breakdown === 'object'
          ? (match.breakdown as Record<string, number>)
          : undefined,
      heuristicScore: numberOrNull(match.heuristicScore),
      learnedProbability: numberOrNull(match.learnedProbability),
      learningBlend: numberOrNull(match.learningBlend),
      learningModel:
        match.learningModel && typeof match.learningModel === 'object'
          ? {
              version:
                typeof (match.learningModel as Record<string, unknown>).version === 'string'
                  ? ((match.learningModel as Record<string, unknown>).version as string)
                  : 'online-logistic-v1',
              sampleCount:
                numberOrNull((match.learningModel as Record<string, unknown>).sampleCount) ?? 0,
              trained: (match.learningModel as Record<string, unknown>).trained === true,
              trainingStatus:
                typeof (match.learningModel as Record<string, unknown>).trainingStatus === 'string'
                  ? ((match.learningModel as Record<string, unknown>).trainingStatus as string)
                  : 'cold_start',
              blendWeight:
                numberOrNull((match.learningModel as Record<string, unknown>).blendWeight) ?? 0,
            }
          : null,
    },
  } as RideSearchResult;
}

function ridePayload(input: CreateRideInput | UpdateRideInput): CreateRideInput {
  return {
    startLabel: input.startLabel.trim(),
    startLat: input.startLat,
    startLng: input.startLng,
    endLabel: input.endLabel.trim(),
    endLat: input.endLat,
    endLng: input.endLng,
    departureTime: input.departureTime,
    seatsAvailable: input.seatsAvailable,
    isFree: input.isFree,
    pricePerKm: input.isFree ? null : (input.pricePerKm ?? null),
    direction: input.direction,
    vehicleMake: input.vehicleMake,
    vehicleModel: input.vehicleModel,
    vehiclePlate: input.vehiclePlate,
  };
}

/** Searches rides through the authenticated mobile API. */
export async function searchAvailableRides(
  filters: RideSearchFilters,
  direction?: 'to_miet' | 'from_miet',
  _organizationId?: string,
): Promise<RideSearchResult[]> {
  const response = await apiJson<RowsResponse<unknown>>('/api/mobile/rides/recommendations', {
    method: 'POST',
    body: JSON.stringify({ filters, direction }),
  });
  const rows = rowsFrom(response);

  trackEvent('ride_search', { resultCount: rows.length });
  return rows.map(normalizeSearchResult);
}

export async function recordMatchFeedback(
  outcomeId: string,
  label: MatchFeedbackLabel,
  comment?: string,
): Promise<void> {
  await apiJson('/api/mobile/rides/match-feedback', {
    method: 'POST',
    body: JSON.stringify({ outcomeId, label, comment }),
  });
}

export async function fetchDrivingRides(_userId: string): Promise<RideListItem[]> {
  const response = await apiJson<RowsResponse<unknown>>('/api/mobile/rides/driving');
  return rowsFrom(response).map(normalizeRideListItem);
}

/** Rides driven by the user, with accepted passengers attached. */
export async function fetchDrivingRideItems(_userId: string): Promise<DrivingRideItem[]> {
  const response = await apiJson<RowsResponse<unknown>>('/api/mobile/rides/driving-items');
  return rowsFrom(response).map((value) => {
    const row = value as RideListItem & {
      passengers?: unknown[];
      pickupPoints?: RidePickupPoint[];
    };
    const passengers: AcceptedPassenger[] = (row.passengers ?? []).flatMap((passenger) => {
      const summary = normalizeDriver(passenger);
      const requestId = asRecord(passenger).requestId;
      return summary && typeof requestId === 'string' ? [{ ...summary, requestId }] : [];
    });
    return { ...normalizeRideListItem(row), passengers, pickupPoints: row.pickupPoints ?? [] };
  });
}

export async function fetchRequestedRides(_userId: string): Promise<RequestedRideItem[]> {
  const response = await apiJson<RowsResponse<unknown>>('/api/mobile/rides/requested');
  return rowsFrom(response).flatMap((value) => {
    const row = value as RideRequest & {
      ride?: Ride | null;
      driver?: unknown;
      pickupPoint?: RidePickupPoint | null;
    };
    if (!row.ride) {
      return [];
    }
    return [
      {
        ...row,
        ride: row.ride,
        driver: normalizeDriver(row.driver),
        pickupPoint: row.pickupPoint ?? null,
      },
    ];
  });
}

export async function fetchUpcomingRide(_userId: string): Promise<UpcomingRide | null> {
  const response = await apiJson<UpcomingRide | null>('/api/mobile/rides/upcoming');
  if (!response) {
    return null;
  }

  if (response.role === 'driver') {
    return { role: 'driver', ride: normalizeRideListItem(response.ride) };
  }

  return {
    role: 'rider',
    ride: normalizeRideListItem(response.ride),
    requestStatus: response.requestStatus,
  };
}

export async function createRide(
  _userId: string,
  input: CreateRideInput,
  organizationId?: string,
): Promise<Ride> {
  await assertValidRideInput(input, organizationId);

  const ride = await apiJson<Ride>('/api/mobile/rides', {
    method: 'POST',
    body: JSON.stringify(ridePayload(input)),
  });

  trackEvent('ride_posted', { seats: input.seatsAvailable, isFree: input.isFree });
  return ride;
}

export async function updateRide(
  _userId: string,
  rideId: string,
  input: UpdateRideInput,
  organizationId?: string,
): Promise<Ride> {
  await assertValidRideInput(input, organizationId);

  return await apiJson<Ride>(`/api/mobile/rides/${encodeURIComponent(rideId)}`, {
    method: 'PATCH',
    body: JSON.stringify(ridePayload(input)),
  });
}

export async function requestRide(rideId: string): Promise<RideRequest> {
  const request = await apiJson<RideRequest>(
    `/api/mobile/rides/${encodeURIComponent(rideId)}/request`,
    { method: 'POST' },
  );
  trackEvent('ride_request_created');
  return request;
}

export async function setRideRequestPickup(
  requestId: string,
  pickup: {
    label: string;
    latitude: number;
    longitude: number;
    scheduledPickupAt?: string | null;
  },
): Promise<RideRequest> {
  return await apiJson<RideRequest>(
    `/api/mobile/requests/${encodeURIComponent(requestId)}/pickup`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        label: pickup.label,
        latitude: pickup.latitude,
        longitude: pickup.longitude,
        scheduledPickupAt: pickup.scheduledPickupAt ?? null,
      }),
    },
  );
}

export async function respondToRideRequest(
  requestId: string,
  decision: 'accepted' | 'rejected',
): Promise<RideRequest> {
  const request = await apiJson<RideRequest>(
    `/api/mobile/requests/${encodeURIComponent(requestId)}/respond`,
    {
      method: 'POST',
      body: JSON.stringify({ decision }),
    },
  );
  trackEvent(decision === 'accepted' ? 'ride_request_accepted' : 'ride_request_rejected');
  return request;
}

export async function fetchDriverRequests(_userId: string): Promise<DriverRequestItem[]> {
  const response = await apiJson<RowsResponse<unknown>>('/api/mobile/rides/requests');
  return rowsFrom(response).flatMap((value) => {
    const row = value as RideRequest & { ride?: Ride | null; rider?: unknown };
    if (!row.ride) {
      return [];
    }
    return [
      {
        ...row,
        ride: row.ride,
        rider: normalizeDriver(row.rider),
      },
    ];
  });
}

export async function fetchNotifications(_userId: string): Promise<AppNotification[]> {
  const response = await apiJson<RowsResponse<AppNotification>>('/api/mobile/notifications');
  return rowsFrom(response);
}

export async function markNotificationsRead(_userId: string): Promise<void> {
  await apiJson<{ ok: true }>('/api/mobile/notifications/read', { method: 'PATCH' });
}

export async function cancelRideRequest(requestId: string): Promise<RideRequest> {
  return await apiJson<RideRequest>(
    `/api/mobile/requests/${encodeURIComponent(requestId)}/cancel`,
    { method: 'POST' },
  );
}

export async function cancelRide(rideId: string): Promise<Ride> {
  const ride = await apiJson<Ride>(`/api/mobile/rides/${encodeURIComponent(rideId)}/cancel`, {
    method: 'POST',
  });
  trackEvent('ride_cancelled', { cancelledBy: 'driver' });
  return ride;
}

export async function startRide(rideId: string): Promise<Ride> {
  return await apiJson<Ride>(`/api/mobile/rides/${encodeURIComponent(rideId)}/start`, {
    method: 'POST',
  });
}

export async function completeRide(rideId: string): Promise<Ride> {
  const ride = await apiJson<Ride>(`/api/mobile/rides/${encodeURIComponent(rideId)}/complete`, {
    method: 'POST',
  });
  trackEvent('ride_completed');
  return ride;
}

export async function revealRideContact(
  rideId: string,
  riderId?: string,
): Promise<RideContact | null> {
  const response = await apiJson<{ contact: RideContact | null }>(
    `/api/mobile/rides/${encodeURIComponent(rideId)}/contact`,
    {
      method: 'POST',
      body: JSON.stringify({ riderId: riderId ?? null }),
    },
  );
  return response.contact;
}
