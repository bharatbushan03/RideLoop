import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { colors } from '@/constants/colors';
import { typography } from '@/constants/typography';
import type { RideRequestStatus, RideStatus } from '@/types/database';

type RideStatusBadgeProps = {
  status: RideStatus;
};

export function RideStatusBadge({ status }: RideStatusBadgeProps) {
  const tone =
    status === 'active' ? 'success' : status === 'completed' ? 'neutral' : ('accent' as const);

  const label =
    status === 'active' ? 'Active' : status === 'completed' ? 'Completed' : 'Cancelled';

  return <Badge label={label} tone={tone} />;
}

type RequestStatusBadgeProps = {
  status: RideRequestStatus;
};

export function RequestStatusBadge({ status }: RequestStatusBadgeProps) {
  const tone =
    status === 'accepted'
      ? 'success'
      : status === 'pending'
        ? 'warning'
        : ('accent' as const);

  const label =
    status === 'accepted'
      ? 'Accepted'
      : status === 'pending'
        ? 'Pending'
        : status === 'rejected'
          ? 'Rejected'
          : 'Cancelled';

  return <Badge label={label} tone={tone} />;
}

type RideMetaProps = {
  seatsAvailable: number;
  isFree: boolean;
  pricePerKm: number | null;
};

export function RidePricingLine({ seatsAvailable, isFree, pricePerKm }: RideMetaProps) {
  const priceLabel = isFree
    ? 'Free ride'
    : pricePerKm != null
      ? `$${pricePerKm.toFixed(2)}/km`
      : 'Paid ride';

  return (
    <View style={styles.metaRow}>
      <Text style={styles.meta}>{seatsAvailable} seat{seatsAvailable === 1 ? '' : 's'}</Text>
      <Text style={styles.dot}>·</Text>
      <Text style={styles.meta}>{priceLabel}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  dot: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.tertiary,
  },
});
