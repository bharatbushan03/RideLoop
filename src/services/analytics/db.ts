import { supabase } from '@/lib/supabase';
import type { AnalyticsEventName, AnalyticsRange, PilotAnalytics } from '@/types/analytics';

// Supabase's generated typegen union doesn't include the newest RPCs.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (supabase.rpc as any).bind(supabase);

const RANGE_DAYS: Record<AnalyticsRange, number | null> = {
  '7d': 7,
  '30d': 30,
  all: null,
};

function rangeBounds(range: AnalyticsRange): { from: string | null; to: string | null } {
  const days = RANGE_DAYS[range];
  if (days === null) {
    return { from: null, to: null };
  }
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

function num(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

/** Aggregate pilot dashboard for a period. Admin-only (enforced server-side). */
export async function fetchPilotAnalytics(range: AnalyticsRange): Promise<PilotAnalytics> {
  const { from, to } = rangeBounds(range);
  const { data, error } = await rpc('admin_pilot_analytics', {
    p_from: from,
    p_to: to,
  });
  if (error) {
    throw error;
  }

  const raw = (data ?? {}) as Record<string, unknown>;
  const period = (raw.period ?? {}) as Record<string, unknown>;
  const events = (raw.events ?? {}) as Record<string, unknown>;

  return {
    period: {
      from: (period.from as string | null) ?? null,
      to: (period.to as string | null) ?? null,
    },
    registeredUsers: num(raw.registered_users),
    verifiedUsers: num(raw.verified_users),
    activeDrivers: num(raw.active_drivers),
    activeRiders: num(raw.active_riders),
    ridesPosted: num(raw.rides_posted),
    rideRequests: num(raw.ride_requests),
    successfulMatches: num(raw.successful_matches),
    completedRides: num(raw.completed_rides),
    cancellationRate:
      typeof raw.cancellation_rate === 'number' ? (raw.cancellation_rate as number) : null,
    averageRating: typeof raw.average_rating === 'number' ? (raw.average_rating as number) : null,
    repeatUsers: num(raw.repeat_users),
    driverSupply: num(raw.driver_supply),
    riderDemand: num(raw.rider_demand),
    events: Object.fromEntries(
      Object.entries(events)
        .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
        .map(([name, count]) => [name as AnalyticsEventName, count]),
    ),
  };
}
