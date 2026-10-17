import {
  RATING_COMMENT_LIMIT,
  RATING_REPORT_REASON_LIMIT,
  RATING_SCORE_LABELS,
  RATING_SCORE_MAX,
  RATING_SCORE_MIN,
} from '@/types/ratings';

/** True while a rating is still editable (within the bounded window). */
export function isRatingEditable(editableUntil: string, now = Date.now()): boolean {
  return new Date(editableUntil).getTime() > now;
}

export function isValidRatingScore(score: number): boolean {
  return Number.isInteger(score) && score >= RATING_SCORE_MIN && score <= RATING_SCORE_MAX;
}

export function ratingScoreLabel(score: number): string {
  return RATING_SCORE_LABELS[score] ?? 'Unknown';
}

/** Trims a comment; returns null when blank so the DB stores NULL. */
export function normalizeRatingComment(comment: string): string | null {
  const trimmed = comment.trim();
  return trimmed.length === 0 ? null : trimmed.slice(0, RATING_COMMENT_LIMIT);
}

/** Trims and caps a report reason at the server limit. */
export function normalizeReportReason(reason: string): string {
  return reason.trim().slice(0, RATING_REPORT_REASON_LIMIT);
}

/** "4.5 average · 12 ratings" / "No ratings yet". */
export function ratingSummaryLabel(avg: number | null, count: number | null): string {
  if (!count || !avg) {
    return 'No ratings yet';
  }
  return `${avg.toFixed(1)} average · ${count} rating${count === 1 ? '' : 's'}`;
}
