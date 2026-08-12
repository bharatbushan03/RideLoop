import { Badge } from '@/components/ui/Badge';
import type { VerificationStatus } from '@/types/verification';

type VerificationStatusBadgeProps = {
  status: VerificationStatus;
  /** When true, label explicitly states government-ID verification (only when status is verified). */
  showFullLabel?: boolean;
};

export function VerificationStatusBadge({
  status,
  showFullLabel = false,
}: VerificationStatusBadgeProps) {
  const tone = statusTone(status);
  const label = showFullLabel ? fullLabel(status) : shortLabel(status);

  return <Badge label={label} tone={tone} />;
}

export function identityStatusMessage(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Your identity has been verified.';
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

/** Never claim government-ID verification unless backend status is verified. */
export function governmentIdVerifiedLabel(isVerified: boolean): string {
  return isVerified
    ? 'Government ID verification confirmed by RideLoop.'
    : 'Not government-ID verified.';
}

function shortLabel(status: VerificationStatus): string {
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

function fullLabel(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Government ID verified';
    case 'pending':
      return 'Verification pending';
    case 'rejected':
      return 'Verification rejected';
    case 'expired':
      return 'Verification expired';
    default:
      return 'Not verified';
  }
}

function statusTone(status: VerificationStatus): 'neutral' | 'accent' | 'success' | 'warning' {
  switch (status) {
    case 'verified':
      return 'success';
    case 'pending':
      return 'warning';
    case 'rejected':
    case 'expired':
      return 'accent';
    default:
      return 'neutral';
  }
}
