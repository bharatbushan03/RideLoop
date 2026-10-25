import { AppState } from 'react-native';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import { fetchLiveRide, subscribeToRideLiveUpdates } from '@/services/ride-live';
import type { LiveRideSnapshot } from '@/types/live-ride';

function liveRideKey(rideId: string) {
  return [...QUERY_KEYS.rides.upcoming(rideId), 'live'] as const;
}

export function useActiveRide(rideId: string) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const query = useQuery({
    queryKey: liveRideKey(rideId),
    queryFn: () => fetchLiveRide(rideId),
    enabled: Boolean(session?.user.id && rideId),
    staleTime: 5_000,
    retry: 2,
  });

  useEffect(() => {
    if (!session?.user.id || !rideId) return undefined;

    const unsubscribe = subscribeToRideLiveUpdates(
      rideId,
      (liveLocation) => {
        queryClient.setQueryData<LiveRideSnapshot>(liveRideKey(rideId), (current) =>
          current ? { ...current, liveLocation } : current,
        );
      },
      (pickup) => {
        queryClient.setQueryData<LiveRideSnapshot>(liveRideKey(rideId), (current) =>
          current
            ? {
                ...current,
                pickupPoints: current.pickupPoints.map((item) =>
                  item.id === pickup.id ? { ...item, ...pickup } : item,
                ),
              }
            : current,
        );
      },
      (ride) => {
        queryClient.setQueryData<LiveRideSnapshot>(liveRideKey(rideId), (current) =>
          current ? { ...current, ride: { ...current.ride, ...ride } } : current,
        );
      },
      (connectedState) => {
        setConnected(connectedState);
        if (connectedState) void queryClient.invalidateQueries({ queryKey: liveRideKey(rideId) });
      },
    );

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void queryClient.invalidateQueries({ queryKey: liveRideKey(rideId) });
    });

    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, [queryClient, rideId, session?.user.id]);

  return { ...query, connected };
}
