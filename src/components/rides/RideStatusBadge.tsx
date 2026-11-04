import { StyleSheet, Text, View } from 'react-native';

import { Badge, type BadgeProps } from '@/components/ui/Badge';
import { Figure } from '@/components/ui/Figure';
import { colors } from '@/constants/colors';
import { typography } from '@/constants/typography';
import type { RideRequestStatus, RideStatus } from '@/types/database';

type RideStatusBadgeProps = {
  status: RideStatus;
  /** Page color, when the badge should match the My Rides tab it sits on. */
  tone?: BadgeProps['tone'];
};

export function RideStatusBadge({ status, tone: toneOverride }: RideStatusBadgeProps) {
  const tone =
    toneOverride ??
    (status === 'active'
      ? 'success'
      : status === 'in_progress'
        ? 'warning'
        : status === 'completed'
          ? 'success'
          : 'error');

  const label =
    status === 'active'
      ? 'Active'
      : status === 'in_progress'
        ? 'In progress'
        : status === 'completed'
          ? 'Completed'
          : 'Cancelled';

  return <Badge label={label} tone={tone} />;
}

type RequestStatusBadgeProps = {
  status: RideRequestStatus;
  /** Page color, when the badge should match the My Rides tab it sits on. */
  tone?: BadgeProps['tone'];
};

export function RequestStatusBadge({ status, tone: toneOverride }: RequestStatusBadgeProps) {
  const tone =
    toneOverride ??
    (status === 'accepted'
      ? 'success'
      : status === 'pending'
        ? 'warning'
        : 'error');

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
  const priced = !isFree && pricePerKm != null;
  return (
    <View style={styles.metaRow}>
      <Text style={styles.meta}>
        <Figure>{seatsAvailable}</Figure> seat{seatsAvailable === 1 ? '' : 's'}
      </Text>
      <Text style={styles.dot}>·</Text>
      <Text style={styles.meta}>
        {priced ? (
          <>
            ₹<Figure>{pricePerKm.toFixed(2)}</Figure>/km
          </>
        ) : (
          'Free ride'
        )}
      </Text>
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
