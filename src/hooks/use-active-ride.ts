import { AppState } from 'react-native';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import { fetchLiveRide, subscribeToRideLiveUpdates } from '@/services/ride-live';
import type { LiveRideSnapshot } from '@/types/live-ride';
import { mergeLivePickup, mergeLiveRideStatus } from '@/utils/live-ride-updates';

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
    const subscribedAt = Date.now();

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
                  item.id === pickup.id ? mergeLivePickup(item, pickup) : item,
                ),
              }
            : current,
        );
      },
      (ride) => {
        queryClient.setQueryData<LiveRideSnapshot>(liveRideKey(rideId), (current) =>
          current ? { ...current, ride: mergeLiveRideStatus(current.ride, ride) } : current,
        );
      },
      (connectedState) => {
        setConnected(connectedState);
        if (connectedState) {
          // If the initial request finished after the channel connected, it is
          // already a current snapshot. Otherwise refresh once to cover the
          // narrow fetch/subscribe race without creating a duplicate startup
          // request on every active-ride screen.
          const state = queryClient.getQueryState<LiveRideSnapshot>(liveRideKey(rideId));
          if (!state?.dataUpdatedAt || state.dataUpdatedAt <= subscribedAt) {
            void queryClient.invalidateQueries({ queryKey: liveRideKey(rideId) });
          }
        }
      },
      () => {
        queryClient.invalidateQueries({ queryKey: liveRideKey(rideId) }).catch(() => undefined);
        queryClient.invalidateQueries({ queryKey: ['ride-translator'] }).catch(() => undefined);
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
