import type { RoleHint } from '@/types/database';

/**
 * Pilot analytics model.
 *
 * Privacy contract: events carry a pseudonymous user UUID and an allowlisted,
 * typed property payload. Properties NEVER include free text, route labels,
 * addresses, contact details, or identifiers of other users. See
 * docs/analytics.md for the full data-flow and metric definitions.
 */

export const ANALYTICS_EVENTS = [
  'signup_started',
  'signup_completed',
  'verification_started',
  'verification_completed',
  'ride_posted',
  'ride_search',
  'ride_viewed',
  'ride_request_created',
  'ride_request_accepted',
  'ride_request_rejected',
  'ride_cancelled',
  'ride_completed',
  'rating_submitted',
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

/** Allowlisted properties per event — the only attributes analytics may store. */
export type AnalyticsEventProperties = {
  signup_started: { channel: 'email' | 'phone' };
  signup_completed: { roleHint: RoleHint };
  verification_started: undefined;
  verification_completed: undefined;
  ride_posted: { seats: number; isFree: boolean };
  ride_search: { resultCount: number };
  ride_viewed: { context: 'preview' | 'request' };
  ride_request_created: undefined;
  ride_request_accepted: undefined;
  ride_request_rejected: undefined;
  ride_cancelled: { cancelledBy: 'driver' };
  ride_completed: undefined;
  rating_submitted: { score: number };
};

export type AnalyticsRange = '7d' | '30d' | 'all';

export type AnalyticsEventCount = { event: AnalyticsEventName; count: number };

/** Aggregate pilot dashboard returned by the admin_pilot_analytics RPC. */
export type PilotAnalytics = {
  period: { from: string | null; to: string | null };
  registeredUsers: number;
  verifiedUsers: number;
  activeDrivers: number;
  activeRiders: number;
  ridesPosted: number;
  rideRequests: number;
  successfulMatches: number;
  completedRides: number;
  cancellationRate: number | null;
  averageRating: number | null;
  repeatUsers: number;
  driverSupply: number;
  riderDemand: number;
  events: Partial<Record<AnalyticsEventName, number>>;
};

export const ANALYTICS_RANGE_OPTIONS: { value: AnalyticsRange; label: string }[] = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
];

export const ANALYTICS_EVENT_LABELS: Record<AnalyticsEventName, string> = {
  signup_started: 'Signup started',
  signup_completed: 'Signup completed',
  verification_started: 'Verification started',
  verification_completed: 'Verification completed',
  ride_posted: 'Ride posted',
  ride_search: 'Ride search',
  ride_viewed: 'Ride viewed',
  ride_request_created: 'Request created',
  ride_request_accepted: 'Request accepted',
  ride_request_rejected: 'Request rejected',
  ride_cancelled: 'Ride cancelled',
  ride_completed: 'Ride completed',
  rating_submitted: 'Rating submitted',
};
