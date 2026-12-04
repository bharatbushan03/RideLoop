import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import { createRealtimeChannel, supabase } from '@/lib/supabase';
import {
  cancelRide,
  cancelRideRequest,
  createRide,
  fetchDriverRequests,
  fetchDrivingRideItems,
  fetchDrivingRides,
  fetchNotifications,
  fetchRequestedRides,
  fetchUpcomingRide,
  markNotificationsRead,
  requestRide,
  setRideRequestPickup,
  respondToRideRequest,
  revealRideContact,
  searchAvailableRides,
  startRide,
  updateRide,
  completeRide,
} from '@/services/rides';
import type { CreateRideInput, RideSearchFilters, UpdateRideInput } from '@/types/rides';

function invalidateRideQueries(queryClient: ReturnType<typeof useQueryClient>, userId?: string) {
  void queryClient.invalidateQueries({ queryKey: ['rides'] });
  if (userId) {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.rides.upcoming(userId) });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.rides.driving(userId) });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.rides.requested(userId) });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.rides.driverRequests(userId) });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications.inbox(userId) });
  }
}

export function useSearchRides(
  filters: RideSearchFilters | null,
  enabled = true,
  direction?: 'to_miet' | 'from_miet',
) {
  const { session, profile } = useAuth();
  const userId = session?.user.id;
  const organizationId = userId ? profile?.organization_id : null;

  return useQuery({
    queryKey: filters
      ? QUERY_KEYS.rides.search(filters, direction, organizationId ?? undefined)
      : (['rides', 'search', 'empty'] as const),
    queryFn: async () =>
      filters ? searchAvailableRides(filters, direction, organizationId ?? undefined) : [],
    enabled: enabled && filters != null,
    staleTime: 15_000,
  });
}

export function useUpcomingRide() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: QUERY_KEYS.rides.upcoming(userId ?? 'anon'),
    queryFn: () => fetchUpcomingRide(userId!),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

export function useDrivingRides() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: QUERY_KEYS.rides.driving(userId ?? 'anon'),
    queryFn: () => fetchDrivingRides(userId!),
    enabled: Boolean(userId),
    staleTime: 15_000,
  });
}

export function useRequestedRides() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: QUERY_KEYS.rides.requested(userId ?? 'anon'),
    queryFn: () => fetchRequestedRides(userId!),
    enabled: Boolean(userId),
    staleTime: 15_000,
  });
}

export function useDriverRequests() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return undefined;
    const channel = createRealtimeChannel(`driver-requests:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ride_requests' },
        () => {
          void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.rides.driverRequests(userId) });
          void queryClient.invalidateQueries({ queryKey: ['rides'] });
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rides' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['rides'] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, userId]);

  return useQuery({
    queryKey: QUERY_KEYS.rides.driverRequests(userId ?? 'anon'),
    queryFn: () => fetchDriverRequests(userId!),
    enabled: Boolean(userId),
    staleTime: 15_000,
  });
}

export function useNotifications() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return undefined;
    const channel = createRealtimeChannel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'app_notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications.inbox(userId) });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, userId]);

  return useQuery({
    queryKey: QUERY_KEYS.notifications.inbox(userId ?? 'anon'),
    queryFn: () => fetchNotifications(userId!),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

export function useCreateRide() {
  const { session, profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRideInput) =>
      createRide(session!.user.id, input, profile?.organization_id ?? undefined),
    onSuccess: () => invalidateRideQueries(queryClient, session?.user.id),
  });
}

export function useUpdateRide() {
  const { session, profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ rideId, input }: { rideId: string; input: UpdateRideInput }) =>
      updateRide(session!.user.id, rideId, input, profile?.organization_id ?? undefined),
    onSuccess: () => invalidateRideQueries(queryClient, session?.user.id),
  });
}

export function useRequestRide() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (rideId: string) => requestRide(rideId),
    onSuccess: () => invalidateRideQueries(queryClient, session?.user.id),
  });
}

export function useSetRideRequestPickup() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      requestId,
      pickup,
    }: {
      requestId: string;
      pickup: {
        label: string;
        latitude: number;
        longitude: number;
        scheduledPickupAt?: string | null;
      };
    }) => setRideRequestPickup(requestId, pickup),
    onSuccess: () => invalidateRideQueries(queryClient, session?.user.id),
  });
}

export function useRespondToRideRequest() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      requestId,
      decision,
    }: {
      requestId: string;
      decision: 'accepted' | 'rejected';
    }) => respondToRideRequest(requestId, decision),
    onSuccess: () => invalidateRideQueries(queryClient, session?.user.id),
  });
}

export function useMarkNotificationsRead() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => markNotificationsRead(session!.user.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.notifications.inbox(session?.user.id ?? 'anon'),
      });
    },
  });
}

export function useDrivingRideItems() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: QUERY_KEYS.rides.drivingItems(userId ?? 'anon'),
    queryFn: () => fetchDrivingRideItems(userId!),
    enabled: Boolean(userId),
    staleTime: 15_000,
  });
}

export function useRevealRideContact() {
  return useMutation({
    mutationFn: ({ rideId, riderId }: { rideId: string; riderId?: string }) =>
      revealRideContact(rideId, riderId),
  });
}

export function useCancelRideRequest() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: string) => cancelRideRequest(requestId),
    onSuccess: () => invalidateRideQueries(queryClient, session?.user.id),
  });
}

export function useCancelRide() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (rideId: string) => cancelRide(rideId),
    onSuccess: () => invalidateRideQueries(queryClient, session?.user.id),
  });
}

export function useStartRide() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (rideId: string) => startRide(rideId),
    onSuccess: () => invalidateRideQueries(queryClient, session?.user.id),
  });
}

export function useCompleteRide() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (rideId: string) => completeRide(rideId),
    onSuccess: () => invalidateRideQueries(queryClient, session?.user.id),
  });
}
