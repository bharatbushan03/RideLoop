import { Image, StyleSheet, Text, View } from 'react-native';

import { RidePricingLine, RideStatusBadge } from '@/components/rides/RideStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { DIRECTION_LABELS } from '@/constants/miet';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { RideListItem } from '@/types/rides';
import { formatMatchDistance } from '@/utils/ride-search';
import { formatDepartureTime, formatRideRoute } from '@/utils/rides';

type RideMatchDisplay = { startKm: number | null; endKm: number | null };

type RideCardProps = {
  ride: RideListItem;
  actionLabel?: string;
  actionLoading?: boolean;
  onAction?: () => void;
  showStatus?: boolean;
  subtitle?: string;
  /** Search match distances — renders an approximate, straight-line note */
  matchInfo?: RideMatchDisplay | null;
  /** Secondary action (e.g. open the Safety Center for this ride) */
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
};

export function DriverAvatar({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const initial = (name.trim().charAt(0) || '?').toUpperCase();

  if (avatarUrl) {
    return (
      <Image
        source={{ uri: avatarUrl }}
        style={styles.avatar}
        accessibilityLabel={`${name} profile photo`}
      />
    );
  }

  return (
    <View style={[styles.avatar, styles.avatarFallback]}>
      <Text style={styles.avatarInitial}>{initial}</Text>
    </View>
  );
}

export function RideCard({
  ride,
  actionLabel,
  actionLoading,
  onAction,
  showStatus = false,
  subtitle,
  matchInfo,
  secondaryActionLabel,
  onSecondaryAction,
}: RideCardProps) {
  const driverName = ride.driver?.full_name ?? 'Driver';
  const driverFirstName = driverName.split(' ')[0] || 'Driver';
  const rating =
    ride.driver && (ride.driver.rating_count ?? 0) > 0
      ? `${(ride.driver.rating_avg ?? 0).toFixed(1)} (${ride.driver.rating_count})`
      : 'No ratings yet';

  const startDistance = formatMatchDistance(matchInfo?.startKm ?? null);
  const endDistance = formatMatchDistance(matchInfo?.endKm ?? null);
  const directionLabel = ride.direction ? DIRECTION_LABELS[ride.direction] : null;

  return (
    <Card title={formatRideRoute(ride.start_label, ride.end_label)} subtitle={subtitle}>
      {directionLabel && (
        <View style={styles.directionBadge}>
          <Text style={styles.directionText}>{directionLabel}</Text>
        </View>
      )}
      <Text style={styles.accessibleLabel} accessibilityLabel={driverName} />
      <Text style={styles.time}>{formatDepartureTime(ride.departure_time)}</Text>
      <RidePricingLine
        seatsAvailable={ride.seats_available}
        isFree={ride.is_free}
        pricePerKm={ride.price_per_km}
      />

      <View style={styles.driverRow}>
        <DriverAvatar name={driverName} avatarUrl={ride.driver?.avatar_url ?? null} />
        <View style={styles.driverInfo}>
          <View style={styles.driverNameRow}>
            <Text style={styles.driverName}>{driverFirstName}</Text>
            {ride.driver?.identity_verified ? (
              <View style={styles.verifiedPill}>
                <Text style={styles.verifiedPillText}>Identity verified</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.rating}>{rating}</Text>
        </View>
      </View>

      {matchInfo ? (
        <View style={styles.matchBlock}>
          <Text style={styles.matchText}>
            {startDistance ?? 'Start distance unknown'} from your start ·{' '}
            {endDistance ?? 'Destination distance unknown'} from your destination
          </Text>
          <Text style={styles.matchNote}>
            Approximate straight-line match — not exact navigation.
          </Text>
        </View>
      ) : null}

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
      {secondaryActionLabel && onSecondaryAction ? (
        <Button
          label={secondaryActionLabel}
          variant="ghost"
          size="sm"
          onPress={onSecondaryAction}
          style={styles.action}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  directionBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brand.primarySoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    marginBottom: spacing.xs,
  },
  directionText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
  },
  time: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    marginTop: spacing.xs,
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surface.border,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.primarySoft,
  },
  avatarInitial: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.brand.primary,
  },
  driverInfo: {
    flex: 1,
    gap: 2,
  },
  driverNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  driverName: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  verifiedPill: {
    backgroundColor: colors.state.successSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  verifiedPillText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.state.success,
  },
  rating: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  matchBlock: {
    marginTop: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface.background,
    gap: 2,
  },
  matchText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  matchNote: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  badgeRow: {
    marginTop: spacing.sm,
  },
  action: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
  },
  accessibleLabel: {
    position: 'absolute',
    left: -9999,
    opacity: 0,
  },
});
