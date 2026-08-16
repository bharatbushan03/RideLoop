import type {
  PublicProfile,
  Ride,
  RideRequest,
  RideRequestStatus,
  RideStatus,
} from '@/types/database';

export type RideSearchFilters = {
  destination?: string;
  /** ISO datetime — rides departing at or after this moment */
  departureFrom?: string;
};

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
};

export type UpcomingRide =
  | { role: 'driver'; ride: RideListItem }
  | { role: 'rider'; ride: RideListItem; requestStatus: RideRequestStatus };

export type { RideStatus, RideRequestStatus };
