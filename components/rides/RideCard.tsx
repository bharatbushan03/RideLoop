import { StyleSheet, Text, View } from 'react-native';

import { RidePricingLine, RideStatusBadge } from '@/components/rides/RideStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { RideListItem } from '@/types/rides';
import { formatDepartureTime, formatRideRoute } from '@/utils/rides';

type RideCardProps = {
  ride: RideListItem;
  actionLabel?: string;
  actionLoading?: boolean;
  onAction?: () => void;
  showStatus?: boolean;
  subtitle?: string;
};

export function RideCard({
  ride,
  actionLabel,
  actionLoading,
  onAction,
  showStatus = false,
  subtitle,
}: RideCardProps) {
  const driverName = ride.driver?.full_name ?? 'Driver';
  const rating =
    ride.driver && (ride.driver.rating_count ?? 0) > 0
      ? `${(ride.driver.rating_avg ?? 0).toFixed(1)} (${ride.driver.rating_count})`
      : 'No ratings yet';

  return (
    <Card title={formatRideRoute(ride.start_label, ride.end_label)} subtitle={subtitle}>
      <Text style={styles.time}>{formatDepartureTime(ride.departure_time)}</Text>
      <RidePricingLine
        seatsAvailable={ride.seats_available}
        isFree={ride.is_free}
        pricePerKm={ride.price_per_km}
      />
      <Text style={styles.driver}>
        {driverName}
        {ride.driver?.identity_verified ? ' · Verified' : ''}
      </Text>
      <Text style={styles.rating}>{rating}</Text>
      {showStatus ? (
        <View style={styles.badgeRow}>
          <RideStatusBadge status={ride.status} />
        </View>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          size="sm"
          loading={actionLoading}
          onPress={onAction}
          style={styles.action}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  time: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    marginTop: spacing.xs,
  },
  driver: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginTop: spacing.sm,
  },
  rating: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.xxs,
  },
  badgeRow: {
    marginTop: spacing.sm,
  },
  action: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
  },
});
