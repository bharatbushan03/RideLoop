/**
 * MIET College Configuration
 * Central configuration for MIET College as the fixed transportation hub.
 */

export const MIET_COLLEGE_NAME = 'MIET College';

/**
 * MIET College coordinates
 * TODO: Update with actual MIET College coordinates
 * Current coordinates are placeholders - replace with real coordinates
 */
export const MIET_COLLEGE_LOCATION = {
  latitude: 32.7273, // Placeholder latitude - update with actual MIET College coordinates
  longitude: 74.8570, // Placeholder longitude - update with actual MIET College coordinates
};

/**
 * Ride direction types for MIET-centered model
 */
export type RideDirection = 'to_miet' | 'from_miet';

/**
 * Direction labels for UI display
 */
export const DIRECTION_LABELS: Record<RideDirection, string> = {
  to_miet: 'TO MIET',
  from_miet: 'FROM MIET',
};

/**
 * Direction descriptions for UI
 */
export const DIRECTION_DESCRIPTIONS: Record<RideDirection, string> = {
  to_miet: 'Going TO MIET College',
  from_miet: 'Going FROM MIET College',
};
