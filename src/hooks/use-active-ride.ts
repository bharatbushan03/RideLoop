import { AppState } from 'react-native';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import { hydrateLiveRide, peekLiveRide, rememberLiveRide } from '@/services/live-ride-cache';
import { fetchLiveRide, subscribeToRideLiveUpdates } from '@/services/ride-live';
import type { LiveRideSnapshot } from '@/types/live-ride';
import type { DrivingRideItem, RequestedRideItem, UpcomingRide } from '@/types/rides';
import { mergeLivePickup, mergeLiveRideStatus } from '@/utils/live-ride-updates';

function liveRideKey(rideId: string) {
  return [...QUERY_KEYS.rides.upcoming(rideId), 'live'] as const;
}

function previewLiveRide(
  queryClient: ReturnType<typeof useQueryClient>,
  rideId: string,
  userId: string,
): LiveRideSnapshot | undefined {
  const cached = peekLiveRide(rideId);
  if (cached) return cached;

  const upcoming = queryClient.getQueryData<UpcomingRide | null>(QUERY_KEYS.rides.upcoming(userId));
  if (upcoming?.ride.id === rideId) {
    return {
      ride: upcoming.ride,
      role: upcoming.role,
      pickupPoints: [],
      liveLocation: null,
      serverTime: new Date(0).toISOString(),
    };
  }

  const driving = queryClient.getQueryData<DrivingRideItem[]>(QUERY_KEYS.rides.drivingItems(userId));
  const driven = driving?.find((ride) => ride.id === rideId);
  if (driven) {
    return {
      ride: driven,
      role: 'driver',
      pickupPoints: driven.pickupPoints ?? [],
      liveLocation: null,
      serverTime: new Date(0).toISOString(),
    };
  }

  const requested = queryClient.getQueryData<RequestedRideItem[]>(QUERY_KEYS.rides.requested(userId));
  const request = requested?.find((item) => item.ride.id === rideId);
  if (!request) return undefined;
  return {
    ride: request.ride,
    role: 'rider',
    pickupPoints: request.pickupPoint ? [request.pickupPoint] : [],
    liveLocation: null,
    serverTime: new Date(0).toISOString(),
  };
}

export function useActiveRide(rideId: string) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const userId = session?.user.id ?? '';

  useEffect(() => {
    if (!rideId) return undefined;
    let cancelled = false;
    void hydrateLiveRide(rideId).then((snapshot) => {
      if (cancelled || !snapshot) return;
      queryClient.setQueryData<LiveRideSnapshot>(liveRideKey(rideId), (current) => current ?? snapshot);
    });
    return () => {
      cancelled = true;
    };
  }, [queryClient, rideId]);

  const query = useQuery({
    queryKey: liveRideKey(rideId),
    queryFn: async () => {
      const started = Date.now();
      // #region agent log
      fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'A',location:'use-active-ride.ts:queryFn',message:'live ride fetch start',data:{hasPreview:previewLiveRide(queryClient,rideId,userId)!=null},timestamp:started})}).catch(()=>{});
      // #endregion
      const snapshot = await fetchLiveRide(rideId);
      rememberLiveRide(snapshot);
      // #region agent log
      fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'A',location:'use-active-ride.ts:queryFn',message:'live ride fetch end',data:{durationMs:Date.now()-started},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      return snapshot;
    },
    enabled: Boolean(userId && rideId),
    placeholderData: () => (userId ? previewLiveRide(queryClient, rideId, userId) : undefined),
    staleTime: 5_000,
    gcTime: 30 * 60_000,
    retry: 1,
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
