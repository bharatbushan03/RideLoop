import type {
  DriverVerificationItemStatus,
  DriverVerificationItemType,
} from '@/types/verification';

const ITEM_LABELS: Record<DriverVerificationItemType, string> = {
  vehicle: 'Vehicle details & RC',
  insurance: 'Insurance policy',
};

export function driverVerificationItemLabel(type: DriverVerificationItemType): string {
  return ITEM_LABELS[type];
}

export function driverVerificationStatusLabel(status: DriverVerificationItemStatus): string {
  switch (status) {
    case 'verified':
      return 'Verified';
    case 'pending':
      return 'Pending';
    case 'rejected':
      return 'Rejected';
    case 'expired':
      return 'Expired';
    default:
      return 'Not Started';
  }
}
