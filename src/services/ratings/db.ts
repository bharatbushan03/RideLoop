import { supabase } from '@/lib/supabase';
import { trackEvent } from '@/services/analytics';
import type { Rating, RatingReport } from '@/types/database';
import type { PublicRatingSummary } from '@/types/ratings';
import { normalizeRatingComment } from '@/utils/ratings';

/**
 * Create a rating for a completed ride via submit_rating. The database
 * enforces: completed ride only, participants only, no self-rating, one
 * rating per rater per ride, 1–5 score, comment limits.
 */
export async function submitRating(
  rideId: string,
  rateeId: string,
  score: number,
  comment: string,
): Promise<Rating> {
  const { data, error } = await supabase.rpc('submit_rating', {
    p_ride_id: rideId,
    p_ratee_id: rateeId,
    p_score: score,
    p_comment: normalizeRatingComment(comment),
  });
  if (error) {
    throw error;
  }
  trackEvent('rating_submitted', { score });
  return data as Rating;
}

/**
 * Edit a rating while the bounded edit window is open (see RATING_EDIT_WINDOW_DAYS).
 * After the window closes, updates are rejected by the database.
 */
export async function updateRating(
  ratingId: string,
  score: number,
  comment: string,
): Promise<Rating> {
  const { data, error } = await supabase.rpc('update_rating', {
    p_rating_id: ratingId,
    p_score: score,
    p_comment: normalizeRatingComment(comment),
  });
  if (error) {
    throw error;
  }
  return data as Rating;
}

/**
 * The ratee flags a rating about them as inappropriate. One report per
 * rating per reporter; pilot admins dismiss or remove it.
 */
export async function reportRating(ratingId: string, reason: string): Promise<RatingReport> {
  const { data, error } = await supabase.rpc('report_rating', {
    p_rating_id: ratingId,
    p_reason: reason,
  });
  if (error) {
    throw error;
  }
  return data as RatingReport;
}

/** The caller's own sent ratings — drives "Rate / Edit / Rated" states. */
export async function fetchMyRatings(userId: string): Promise<Rating[]> {
  const { data, error } = await supabase
    .from('ratings')
    .select('*')
    .eq('rater_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }
  return (data ?? []) as Rating[];
}

/**
 * Public recent rating summaries for a profile. Removed-by-moderation ratings
 * are filtered server-side; no moderation metadata is ever returned.
 */
export async function fetchPublicRatings(
  userId: string,
  limit = 5,
): Promise<PublicRatingSummary[]> {
  const { data, error } = await supabase.rpc('get_public_ratings', {
    p_user_id: userId,
    p_limit: limit,
  });
  if (error) {
    throw error;
  }
  return (data ?? []) as PublicRatingSummary[];
}
