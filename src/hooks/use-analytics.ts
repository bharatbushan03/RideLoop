import { useQuery } from '@tanstack/react-query';

import { fetchPilotAnalytics } from '@/services/analytics/db';
import type { AnalyticsRange } from '@/types/analytics';

export const ANALYTICS_QUERY_KEYS = {
  pilot: (range: AnalyticsRange) => ['analytics', 'pilot', range] as const,
} as const;

/** Aggregate pilot analytics for a period. Admin-only (enforced server-side). */
export function usePilotAnalytics(range: AnalyticsRange) {
  return useQuery({
    queryKey: ANALYTICS_QUERY_KEYS.pilot(range),
    queryFn: () => fetchPilotAnalytics(range),
    staleTime: 30_000,
  });
}
