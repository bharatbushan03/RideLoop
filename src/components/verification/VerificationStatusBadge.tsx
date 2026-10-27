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

export function verificationStatusMessage(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Your account is verified.';
    case 'pending':
      return 'Verification is in progress.';
    case 'rejected':
      return 'Verification could not be completed.';
    case 'expired':
      return 'Your verification has expired.';
    default:
      return 'Verification has not started.';
  }
}

function labelFor(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Account verified';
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
