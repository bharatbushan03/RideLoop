import type {
  NotificationPreferenceKey,
  NotificationPreferences,
  NotificationType,
  PushData,
} from '@/types/notifications';

/**
 * Notification utilities. Pure — no RN or Supabase imports, so the mapping
 * below can be unit-tested in Node and used as the client-side mirror of the
 * server-side `notification_pref_for_type()` in
 * supabase/migrations/20260817040000_notifications.sql.
 */

/** Defaults used when a user has no preferences row yet (mirrors the SQL DDL). */
export function defaultNotificationPreferences(): NotificationPreferences {
  return {
    ride_requests: true,
    request_updates: true,
    ride_cancellations: true,
    ride_reminders: true,
    ride_completions: true,
    ratings: true,
    achievements: true,
  };
}

/**
 * Maps a notification event to the preference that gates it.
 * Must stay in sync with notification_pref_for_type() in the migration.
 */
export function notificationPreferenceKey(
  type: NotificationType,
): NotificationPreferenceKey | null {
  switch (type) {
    case 'request_received':
      return 'ride_requests';
    case 'request_accepted':
    case 'request_rejected':
    case 'request_cancelled':
      return 'request_updates';
    case 'ride_cancelled':
      return 'ride_cancellations';
    case 'ride_reminder':
    case 'pickup_reminder':
    case 'pickup_final_reminder':
    case 'pickup_time_reached':
    case 'driver_approaching':
    case 'driver_arrived':
    case 'ride_started':
    case 'destination_approaching':
      return 'ride_reminders';
    case 'ride_completed':
      return 'ride_completions';
    case 'rating_reminder':
      return 'ratings';
    case 'achievement_earned':
      return 'achievements';
    case 'safe_arrival_pending':
    case 'safe_arrival_confirmed':
      return 'ride_completions';
  }
}

/**
 * Push payload data: only { type, rideId }. Anything more (route labels,
 * names, contacts) is a privacy violation and must never be added here —
 * the tests enforce this.
 */
export function buildPushData(type: NotificationType, rideId: string | null): PushData {
  return { type, rideId };
}

export type PushPermissionStatus = 'granted' | 'denied' | 'undetermined';

export function permissionStatusLabel(status: PushPermissionStatus): string {
  switch (status) {
    case 'granted':
      return 'Enabled';
    case 'denied':
      return 'Disabled';
    case 'undetermined':
      return 'Not requested';
  }
}
