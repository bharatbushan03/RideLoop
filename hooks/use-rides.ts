import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import {
  cancelRide,
  cancelRideRequest,
  createRide,
  fetchDrivingRides,
  fetchRequestedRides,
  fetchUpcomingRide,
  requestRide,
  searchAvailableRides,
} from '@/services/rides';
import type { CreateRideInput, RideSearchFilters } from '@/types/rides';

function invalidateRideQueries(queryClient: ReturnType<typeof useQueryClient>, userId?: string) {
  void queryClient.invalidateQueries({ queryKey: ['rides'] });
  if (userId) {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.rides.upcoming(userId) });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.rides.driving(userId) });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.rides.requested(userId) });
  }
}

export function useSearchRides(filters: RideSearchFilters, enabled = true) {
  return useQuery({
    queryKey: QUERY_KEYS.rides.search(filters),
    queryFn: () => searchAvailableRides(filters),
    enabled,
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

export function useCreateRide() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRideInput) => createRide(session!.user.id, input),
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
