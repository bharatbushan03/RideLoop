import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth-provider';
import { fetchTranslatorAvailability } from '@/services/translator';
import type { LiveRideSnapshot } from '@/types/live-ride';

export function useTranslatorAvailability(snapshot: LiveRideSnapshot, connected: boolean) {
  const { session, profile } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;
  const organizationId = profile?.organization_id;
  const rideId = snapshot.ride.id;
  const queryKey = ['ride-translator', userId, organizationId, rideId];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchTranslatorAvailability(rideId, signal),
    enabled: Boolean(userId && organizationId),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
  });
  // Events trigger a fresh server decision; no event payload grants permission.
  const pickupVersion = snapshot.pickupPoints.map((point) =>
    `${point.id}:${point.pickup_status}:${point.confirmed_by}:${point.picked_up_at}`).sort().join('|');
  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ['ride-translator', userId, organizationId, rideId] }).catch(() => undefined);
  }, [queryClient, userId, organizationId, rideId, snapshot.ride.status, pickupVersion, connected]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') queryClient.invalidateQueries({ queryKey: ['ride-translator', userId, organizationId, rideId] }).catch(() => undefined);
    });
    return () => listener.remove();
  }, [queryClient, userId, organizationId, rideId]);
  return query;
}
