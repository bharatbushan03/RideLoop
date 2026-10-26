import type { Ride } from '@/types/database';
import type { RideDriverSummary } from '@/types/rides';
import { directionLabel as formatDirectionLabel } from '@/constants/miet';
import {
  firstName,
  formatDepartureTime,
  formatPricePerKm,
  formatRating,
  formatRideRoute,
} from '@/utils/rides';

export type RiderSummary = {
  full_name: string | null;
  rating_avg: number;
  rating_count: number;
  verification_status: string;
};

export type RequestSummary = {
  routeLabel: string;
  directionLabel: string | null;
  departureLabel: string;
  priceLabel: string;
  seatsLabel: string;
  driverName: string;
  driverFirstName: string;
  driverRatingLabel: string;
  driverVerified: boolean;
  riderName: string;
  riderFirstName: string;
  riderRatingLabel: string;
  riderVerified: boolean;
};

/**
 * Builds every display string for the Request Seat confirmation screen.
 * Inputs are the ride + public driver summary + the rider's own profile —
 * never contact details of the driver.
 */
export function buildRequestSummary(
  ride: Ride,
  driver: RideDriverSummary | null,
  rider: RiderSummary | null,
  organizationName?: string | null,
): RequestSummary {
  const driverName = driver?.full_name ?? 'Driver';
  const riderName = rider?.full_name ?? 'GREENCOMMUTE member';
  const directionLabel = ride.direction
    ? formatDirectionLabel(ride.direction, organizationName)
    : null;

  return {
    routeLabel: formatRideRoute(ride.start_label, ride.end_label),
    directionLabel,
    departureLabel: formatDepartureTime(ride.departure_time),
    priceLabel: formatPricePerKm(ride.is_free, ride.price_per_km),
    seatsLabel: `${ride.seats_available} seat${ride.seats_available === 1 ? '' : 's'} available`,
    driverName,
    driverFirstName: driver?.full_name ? firstName(driver.full_name) : 'Driver',
    driverRatingLabel: formatRating(driver?.rating_avg ?? null, driver?.rating_count ?? null),
    driverVerified: Boolean(driver?.identity_verified),
    riderName,
    riderFirstName: rider?.full_name ? firstName(rider.full_name) : 'GreenCommute member',
    riderRatingLabel: formatRating(rider?.rating_avg ?? null, rider?.rating_count ?? null),
    riderVerified: rider?.verification_status === 'verified',
  };
}
