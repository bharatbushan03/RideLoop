import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';
import type { AnalyticsEventName, AnalyticsEventProperties } from '@/types/analytics';

/**
 * Pilot analytics tracking.
 *
 * Events are appended to the `analytics_events` table as pseudonymous rows
 * (opaque user UUID + allowlisted properties — see types/analytics.ts). The
 * insert is fire-and-forget: analytics must never block or break a product
 * flow, so failures are logged in dev and silently dropped in production.
 *
 * RLS: clients may only insert rows with their own user_id (or null before
 * sign-in) and can never read events back. Aggregates come from the
 * admin-only admin_pilot_analytics RPC.
 */

let currentUserId: string | null = null;
let analyticsTrackingEnabled = true;
let loggedMissingTableHint = false;

function isMissingAnalyticsTableError(message: string): boolean {
  return (
    message.includes("Could not find the table 'public.analytics_events' in the schema cache") ||
    message.includes('relation "analytics_events" does not exist')
  );
}

/** Keeps the analytics actor in sync with the auth session (see AuthProvider). */
export function setAnalyticsUserId(userId: string | null): void {
  currentUserId = userId;
}

export function trackEvent<E extends AnalyticsEventName>(
  event: E,
  properties?: AnalyticsEventProperties[E],
): void {
  if (!env.isConfigured || !analyticsTrackingEnabled) {
    return;
  }

  void supabase
    .from('analytics_events')
    .insert({
      event_name: event,
      user_id: currentUserId,
      properties: (properties ?? {}) as Json,
    })
    .then(({ error }) => {
      if (error) {
        if (isMissingAnalyticsTableError(error.message)) {
          analyticsTrackingEnabled = false;
          if (!loggedMissingTableHint && __DEV__) {
            loggedMissingTableHint = true;
            console.log(
              '[analytics] disabled: analytics_events table missing. Apply Supabase migrations to enable tracking.',
            );
          }
          return;
        }
        console.warn(`[analytics] failed to track ${event}:`, error.message);
      }
    });
}
