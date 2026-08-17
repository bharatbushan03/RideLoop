import { haversineDistanceMeters } from './route';

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected' | 'expired';

export type RideStatus = 'active' | 'completed' | 'cancelled';

export type DriverRide = {
  origin: { latitude: number; longitude: number };
  destination: { latitude: number; longitude: number };
  departureTime: Date;
  seatsAvailable: number;
  verificationStatus: VerificationStatus;
  rating: number;
  status: RideStatus;
};

export type RiderRequest = {
  origin: { latitude: number; longitude: number };
  destination: { latitude: number; longitude: number };
  desiredDepartureTime: Date;
};

export type MatchConfig = {
  MAX_ORIGIN_DISTANCE_KM: number;
  MAX_DESTINATION_DISTANCE_KM: number;
  MAX_DEPARTURE_DIFFERENCE_MINUTES: number;
};

export type MatchScoreBreakdown = {
  originProximity: number;
  destinationProximity: number;
  departureTime: number;
  routeDirection: number;
  availableSeats: number;
  verification: number;
  driverRating: number;
};

export type MatchResult = {
  score: number;
  breakdown: MatchScoreBreakdown;
  originDistanceKm: number | null;
  destinationDistanceKm: number | null;
  timeDifferenceMinutes: number | null;
  directionLabel: string;
};

/**
 * Computes the directional alignment between two routes using the dot product
 * of their direction vectors. Returns a value in [0, 1]:
 *   1 = same general direction,
 *   0 = opposite directions,
 *   0.5 = perpendicular routes.
 */
function computeRouteDirectionScore(
  driverOrigin: { latitude: number; longitude: number },
  driverDestination: { latitude: number; longitude: number },
  riderOrigin: { latitude: number; longitude: number },
  riderDestination: { latitude: number; longitude: number },
): number {
  const dLat = driverDestination.latitude - driverOrigin.latitude;
  const dLng = driverDestination.longitude - driverOrigin.longitude;
  const rLat = riderDestination.latitude - riderOrigin.latitude;
  const rLng = riderDestination.longitude - riderOrigin.longitude;

  const dot = dLat * rLat + dLng * rLng;
  const driverMagSq = dLat * dLat + dLng * dLng;
  const riderMagSq = rLat * rLat + rLng * rLng;

  if (driverMagSq === 0 || riderMagSq === 0) {
    return 0.5;
  }

  const cosTheta = dot / Math.sqrt(driverMagSq * riderMagSq);

  if (cosTheta > 0.866) {
    return 1; // within 30 degrees, very similar direction
  }
  if (cosTheta > 0) {
    return 0.5; // roughly same general direction (0-90 degrees)
  }
  if (cosTheta < -0.866) {
    return 0; // within 30 degrees of opposite direction
  }
  return 0.2; // generally opposite direction (90-180 degrees)
}

/**
 * Maps a verification status to a score in [0, 1].
 */
function verificationStatusToScore(status: VerificationStatus): number {
  switch (status) {
    case 'verified':
      return 1;
    case 'pending':
      return 0.5;
    default:
      return 0;
  }
}

/**
 * Calculates a match score between a rider request and a driver ride.
 * All thresholds are configurable via MatchConfig.
 * Returns a normalized score in [0, 1] where 1 is the best match.
 * Cancelled rides and rides with no available seats return a score of 0.
 */
export function calculateMatchScore(
  rider: RiderRequest,
  driverRide: DriverRide,
  config: MatchConfig,
): MatchResult {
  // --- Cancelled ride: no match possible ---
  if (driverRide.status === 'cancelled') {
    return {
      score: 0,
      breakdown: {
        originProximity: 0,
        destinationProximity: 0,
        departureTime: 0,
        routeDirection: 0,
        availableSeats: 0,
        verification: 0,
        driverRating: 0,
      },
      originDistanceKm: 0,
      destinationDistanceKm: 0,
      timeDifferenceMinutes: 0,
      directionLabel: 'Cancelled ride',
    };
  }

  // --- Origin proximity ---
  const originDistanceMeters = haversineDistanceMeters(
    rider.origin,
    driverRide.origin,
  );
  const originDistanceKm = originDistanceMeters / 1000;
  const originProximity =
    originDistanceKm <= config.MAX_ORIGIN_DISTANCE_KM
      ? 1 - originDistanceKm / config.MAX_ORIGIN_DISTANCE_KM
      : 0;

  // --- Destination proximity ---
  const destinationDistanceMeters = haversineDistanceMeters(
    rider.destination,
    driverRide.destination,
  );
  const destinationDistanceKm = destinationDistanceMeters / 1000;
  const destinationProximity =
    destinationDistanceKm <= config.MAX_DESTINATION_DISTANCE_KM
      ? 1 - destinationDistanceKm / config.MAX_DESTINATION_DISTANCE_KM
      : 0;

  // --- Departure-time difference ---
  const timeDifferenceMinutes = Math.abs(
    driverRide.departureTime.getTime() - rider.desiredDepartureTime.getTime(),
  ) / 60_000;
  const departureTimeScore =
    timeDifferenceMinutes <= config.MAX_DEPARTURE_DIFFERENCE_MINUTES
      ? 1 - timeDifferenceMinutes / config.MAX_DEPARTURE_DIFFERENCE_MINUTES
      : 0;

  // --- Route direction ---
  const directionScore = computeRouteDirectionScore(
    driverRide.origin,
    driverRide.destination,
    rider.origin,
    rider.destination,
  );

  // --- Available seats: if 0, no match ---
  if (driverRide.seatsAvailable <= 0) {
    return {
      score: 0,
      breakdown: {
        originProximity: 0,
        destinationProximity: 0,
        departureTime: 0,
        routeDirection: 0,
        availableSeats: 0,
        verification: 0,
        driverRating: 0,
      },
      originDistanceKm: Number.isFinite(originDistanceKm) ? originDistanceKm : null,
      destinationDistanceKm: Number.isFinite(destinationDistanceKm)
        ? destinationDistanceKm
        : null,
      timeDifferenceMinutes: Number.isFinite(timeDifferenceMinutes)
        ? timeDifferenceMinutes
        : null,
      directionLabel: 'No seats',
    };
  }
  const availableSeatsScore = 1;

  // --- Verification status ---
  const verificationScore = verificationStatusToScore(driverRide.verificationStatus);

  // --- Driver rating (normalized to 0-1, assuming 0-5 scale) ---
  const driverRatingScore = Math.max(0, Math.min(1, driverRide.rating / 5));

  // --- Normalized final score (equal weighted average of 7 factors) ---
  // 7 factors: origin, destination, time, direction, seats, verification, rating
  // Each contributes 1/7 to the final score
  const score =
    (originProximity +
      destinationProximity +
      departureTimeScore +
      directionScore +
      availableSeatsScore +
      verificationScore +
      driverRatingScore) /
    7;

  const directionLabel =
    directionScore === 1
      ? 'Same direction'
      : directionScore === 0.5
      ? 'Crosswise'
      : 'Opposite direction';

  return {
    score: Math.max(0, Math.min(1, score)),
    breakdown: {
      originProximity,
      destinationProximity,
      departureTime: departureTimeScore,
      routeDirection: directionScore,
      availableSeats: availableSeatsScore,
      verification: verificationScore,
      driverRating: driverRatingScore,
    },
    originDistanceKm: Number.isFinite(originDistanceKm) ? originDistanceKm : null,
    destinationDistanceKm: Number.isFinite(destinationDistanceKm)
      ? destinationDistanceKm
      : null,
    timeDifferenceMinutes: Number.isFinite(timeDifferenceMinutes)
      ? timeDifferenceMinutes
      : null,
    directionLabel,
  };
}

/** Default configuration values (configurable by the host app). */
export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  MAX_ORIGIN_DISTANCE_KM: 50,
  MAX_DESTINATION_DISTANCE_KM: 50,
  MAX_DEPARTURE_DIFFERENCE_MINUTES: 120,
};