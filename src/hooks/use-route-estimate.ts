import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { mapsService } from '@/services/maps';
import type { SelectedLocation } from '@/types/location';

export function useRouteEstimate(
  start: SelectedLocation | null,
  end: SelectedLocation | null,
  enabled = true,
) {
  return useQuery({
    queryKey: QUERY_KEYS.routeEstimate(start?.placeId ?? 'none', end?.placeId ?? 'none'),
    queryFn: () => mapsService.estimateRouteDistance(start!, end!),
    enabled: enabled && Boolean(start && end),
    staleTime: 60_000,
  });
}

export function useRouteGeometry(
  start: SelectedLocation | null,
  end: SelectedLocation | null,
  enabled = true,
) {
  return useQuery({
    queryKey: QUERY_KEYS.routeGeometry(start?.placeId ?? 'none', end?.placeId ?? 'none'),
    queryFn: () => mapsService.getRouteGeometry(start!, end!),
    enabled: enabled && Boolean(start && end),
    staleTime: 60_000,
  });
}
