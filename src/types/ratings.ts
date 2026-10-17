/** How long (days) after creation a rating can be edited. After this, it is locked. */
export const RATING_EDIT_WINDOW_DAYS = 7;

export const RATING_SCORE_MIN = 1;
export const RATING_SCORE_MAX = 5;
export const RATING_COMMENT_LIMIT = 1000;
export const RATING_REPORT_REASON_LIMIT = 500;

export const RATING_SCORE_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Great',
  5: 'Excellent',
};

export type RatingScore = 1 | 2 | 3 | 4 | 5;

export type RatingReportStatus = 'open' | 'dismissed' | 'removed';

/** Payload for creating or updating a rating. */
export type RatingSubmission = {
  score: RatingScore;
  comment: string;
};

/**
 * One row of the public "recent rating summary" for a profile. Contains ONLY
 * what outsiders are allowed to see: rating id (needed to report it), rater
 * name, score, comment, created_at. Moderation metadata (report status,
 * reporters, resolutions) never appears.
 */
export type PublicRatingSummary = {
  rating_id: string;
  rater_name: string | null;
  score: number;
  comment: string | null;
  created_at: string;
};

/** Navigation params for the rate-a-ride screen. */
export type RateRideParams = {
  rideId: string;
  /** Present when editing an existing rating instead of creating one. */
  ratingId?: string | null;
  rateeId: string;
  rateeName: string;
  rideLabel: string;
  /** True when the rater is the driver of the ride (affects copy only). */
  isDriver: boolean;
  /** Present when editing: the user's current score and comment for prefill. */
  currentScore?: RatingScore | null;
  currentComment?: string | null;
};
