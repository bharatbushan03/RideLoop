/**
 * Client-side notification types.
 *
 * Push payloads (server-side push_queue.data) carry ONLY { type, rideId } —
 * never route labels, contact details, or names. These types mirror that
 * contract so a payload that violates it cannot typecheck.
 */

export const NOTIFICATION_TYPES = [
  'request_received',
  'request_accepted',
  'request_rejected',
  'request_cancelled',
  'ride_cancelled',
  'ride_reminder',
  'pickup_reminder',
  'pickup_final_reminder',
  'pickup_time_reached',
  'driver_approaching',
  'driver_arrived',
  'ride_started',
  'destination_approaching',
  'ride_completed',
  'rating_reminder',
  'achievement_earned',
  'safe_arrival_pending',
  'safe_arrival_confirmed',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_PREFERENCE_KEYS = [
  'ride_requests',
  'request_updates',
  'ride_cancellations',
  'ride_reminders',
  'ride_completions',
  'ratings',
  'achievements',
] as const;

export type NotificationPreferenceKey = (typeof NOTIFICATION_PREFERENCE_KEYS)[number];

export type NotificationPreferences = Record<NotificationPreferenceKey, boolean>;

export const PREFERENCE_LABELS: Record<NotificationPreferenceKey, string> = {
  ride_requests: 'Ride requests',
  request_updates: 'Request updates',
  ride_cancellations: 'Ride cancellations',
  ride_reminders: 'Upcoming ride reminders',
  ride_completions: 'Ride completions',
  ratings: 'Rating reminders',
  achievements: 'Achievements and milestones',
};

/** Push payload data — intentionally limited to type + rideId. */
export type PushData = {
  type: NotificationType;
  rideId: string | null;
};
