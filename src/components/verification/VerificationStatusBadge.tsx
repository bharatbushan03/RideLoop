import { Badge } from '@/components/ui/Badge';
import type { VerificationStatus } from '@/types/verification';

type VerificationStatusBadgeProps = {
  status: VerificationStatus;
};

export function VerificationStatusBadge({ status }: VerificationStatusBadgeProps) {
  const tone = statusTone(status);
  const label = labelFor(status);

  return <Badge label={label} tone={tone} />;
}

export function identityStatusMessage(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Your identity has been verified through manual pilot review.';
    case 'pending':
      return 'Identity verification is in progress.';
    case 'rejected':
      return 'Identity verification could not be completed.';
    case 'expired':
      return 'Your identity verification has expired. You may submit again.';
    default:
      return 'Identity verification has not started.';
  }
}

/**
 * Honest review label. GREENCOMMUTE does not perform automated government-ID
 * checks in this build — verification is a manual pilot review, so we never
 * claim "government ID verified" even when the backend status is verified.
 */
export function identityReviewLabel(isVerified: boolean): string {
  return isVerified
    ? 'Verified through manual pilot review — not a government ID check.'
    : 'Not verified yet.';
}

function labelFor(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Identity verified';
    case 'pending':
      return 'Pending review';
    case 'rejected':
      return 'Rejected';
    case 'expired':
      return 'Expired';
    default:
      return 'Unverified';
  }
}

function statusTone(
  status: VerificationStatus,
): 'neutral' | 'accent' | 'success' | 'warning' | 'error' {
  switch (status) {
    case 'verified':
      return 'success';
    case 'pending':
      return 'warning';
    case 'rejected':
    case 'expired':
      return 'error';
    default:
      return 'neutral';
  }
}
