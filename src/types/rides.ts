import type {
  PublicProfile,
  Ride,
  RideRequest,
  RideRequestStatus,
  RideStatus,
} from '@/types/database';
import type { RidePickupPoint } from '@/types/live-ride';

export interface RideCostInfo {
  distanceMeters: number;
  distanceKm: number;
  distanceLabel: string;
  vehicleMake: string | null;
  vehicleModel: string | null;
  vehiclePlate: string | null;
  baseCostPerKm: number;
  averageDriverCostPerKm: number;
  estimatedDriverRevenue: number;
  efficiencyScore: number;
  durationSeconds: number | null;
}

export type RideSortOption = 'departure' | 'route' | 'price' | 'rating';

export interface RideCostResult extends RideCostInfo {}

export interface CarCostProfile {
  baseCost: number;
  avgRating: number | null;
}

export interface VehicleCostProfile {
  vehicle_make: string | null;
  vehicle_model: string | null;
  vehicle_plate: string | null;
  rating_avg: number | null;
  price_per_km: number | null;
}

export interface SimulatedVehicleData {
  [make: string]: { baseCost: number; avgRating: number | null };
}

/** Params for the search-results screen. The search itself always covers the whole day. */
export type RideSearchResultsParams = {
  filters: RideSearchFilters;
  direction: 'to_miet' | 'from_miet';
  startLabel: string;
  endLabel: string;
  /** Local date YYYY-MM-DD shown on the results page. */
  departureDate: string;
};

export type RideSearchFilters = {
  /** ISO datetime — earliest acceptable departure (inclusive) */
  departureFrom: string;
  /** ISO datetime — latest acceptable departure (inclusive); null = any time */
  departureTo: string | null;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  /** Radius around the start point in km */
  startRadiusKm: number;
  /** Radius around the destination in km */
  endRadiusKm: number;
  sortBy: RideSortOption;
};

/** Straight-line (haversine) match distances — approximations, not navigation. */
export type RideMatchInfo = {
  /** Km from the search start point to the ride start; null when not computed */
  startKm: number | null;
  /** Km from the search destination to the ride end; null when not computed */
  endKm: number | null;
  /** Bounded match quality; higher is better. Null when no geography is given. */
  score: number | null;
  /** Server-side hybrid matching explanation and feature signals. */
  reasons?: string[];
  /** Matching outcome id used for explicit feedback, when telemetry is available. */
  outcomeId?: string | null;
  /** Approximate endpoint-deviation proxy, never presented as exact routing. */
  estimatedDetourKm?: number | null;
  detourEstimateLabel?: string | null;
  modelVersion?: string | null;
  breakdown?: Record<string, number>;
  heuristicScore?: number | null;
  learnedProbability?: number | null;
  learningBlend?: number | null;
  learningModel?: {
    version: string;
    sampleCount: number;
    trained: boolean;
    trainingStatus: string;
    blendWeight: number;
  } | null;
};

export type RideSearchResult = RideListItem & {
  match: RideMatchInfo;
};

export type MatchFeedbackLabel = 'useful' | 'not_useful' | 'requested' | 'accepted' | 'completed';

export type CreateRideInput = {
  startLabel: string;
  startLat: number;
  startLng: number;
  endLabel: string;
  endLat: number;
  endLng: number;
  departureTime: string;
  seatsAvailable: number;
  isFree: boolean;
  pricePerKm?: number | null;
  direction: 'to_miet' | 'from_miet';
  vehicleMake?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
};

/** Editable fields of an active ride. Same shape as creation. */
export type UpdateRideInput = CreateRideInput;

/**
 * Serializable route params for the RidePreview screen.
 * Reconstructed into SelectedLocation values on the preview screen.
 */
export type RideDraftParams = {
  startPlaceId: string;
  startLabel: string;
  startLat: number;
  startLng: number;
  endPlaceId: string;
  endLabel: string;
  endLat: number;
  endLng: number;
  departureTime: string;
  seatsAvailable: number;
  isFree: boolean;
  pricePerKm: number | null;
  direction: 'to_miet' | 'from_miet';
  vehicleMake: string | null;
  vehicleModel: string | null;
  vehiclePlate: string | null;
};

export type RideSuccessParams = {
  ride: Ride;
  /** True when the flow was an edit, false when a fresh publish. */
  isUpdate: boolean;
};

export type EditRideParams = {
  rideId: string;
};

/**
 * Serializable params for the Request Seat confirmation screen.
 * Carries the ride + public driver summary — never contact details.
 */
export type RequestSeatParams = {
  ride: RideListItem;
};

/**
 * A ride request as seen by the driver: the request + ride + public rider
 * summary (name, avatar, rating, verified status — never contact details).
 */
export type DriverRequestItem = RideRequest & {
  ride: Ride;
  rider: RideDriverSummary | null;
};

export type RideDriverSummary = Pick<
  PublicProfile,
  'id' | 'full_name' | 'avatar_url' | 'rating_avg' | 'rating_count' | 'identity_verified'
>;

export type RideListItem = Ride & {
  driver: RideDriverSummary | null;
};

export type RequestedRideItem = RideRequest & {
  ride: Ride;
  driver: RideDriverSummary | null;
  pickupPoint?: RidePickupPoint | null;
};

export type UpcomingRide =
  | { role: 'driver'; ride: RideListItem }
  | { role: 'rider'; ride: RideListItem; requestStatus: RideRequestStatus };

/**
 * My Rides tabs. Server data is fetched once and classified client-side so a
 * single invalidate keeps every tab fresh.
 */
export type MyRideTab = 'upcoming' | 'requests' | 'completed' | 'cancelled';

/**
 * A passenger with an ACCEPTED request on one of the user's rides, as seen by
 * the driver. Public summary only — never contact details (those flow through
 * reveal_ride_contact after an explicit user action).
 */
export type AcceptedPassenger = RideDriverSummary & {
  requestId: string;
};

/** A ride the user drives, with its accepted passengers attached. */
export type DrivingRideItem = RideListItem & {
  passengers: AcceptedPassenger[];
  pickupPoints?: RidePickupPoint[];
};

/**
 * Contact details returned by reveal_ride_contact — ONLY between participants
 * of an accepted ride. Never present in list queries or summaries.
 */
export type RideContact = {
  full_name: string;
  phone: string;
  email: string;
};

export type { RideStatus, RideRequestStatus };
