import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import {
  fetchMyRatings,
  fetchPublicRatings,
  reportRating,
  submitRating,
  updateRating,
} from '@/services/ratings';

function invalidateRatingQueries(queryClient: ReturnType<typeof useQueryClient>, userId?: string) {
  if (userId) {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ratings.sent(userId) });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ratings.received(userId) });
    void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.profile(userId) });
  }
}

/** Ratings the user has sent — drives Rate / Edit / Rated states in My Rides. */
export function useMyRatings() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: QUERY_KEYS.ratings.sent(userId ?? 'anon'),
    queryFn: () => fetchMyRatings(userId!),
    enabled: Boolean(userId),
    staleTime: 15_000,
  });
}

/** Recent public rating summaries for a profile (removed ratings filtered). */
export function usePublicRatings(userId: string | null | undefined, limit = 5) {
  return useQuery({
    queryKey: QUERY_KEYS.ratings.received(userId ?? 'anon'),
    queryFn: () => fetchPublicRatings(userId!, limit),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
}

export function useSubmitRating() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      rideId,
      rateeId,
      score,
      comment,
    }: {
      rideId: string;
      rateeId: string;
      score: number;
      comment: string;
    }) => submitRating(rideId, rateeId, score, comment),
    onSuccess: () => invalidateRatingQueries(queryClient, session?.user.id),
  });
}

export function useUpdateRating() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      ratingId,
      score,
      comment,
    }: {
      ratingId: string;
      score: number;
      comment: string;
    }) => updateRating(ratingId, score, comment),
    onSuccess: () => invalidateRatingQueries(queryClient, session?.user.id),
  });
}

export function useReportRating() {
  return useMutation({
    mutationFn: ({ ratingId, reason }: { ratingId: string; reason: string }) =>
      reportRating(ratingId, reason),
  });
}
