import { Image, StyleSheet, Text, View } from 'react-native';
import IconFlag from '@tabler/icons-react-native/IconFlag';
import IconMapPin from '@tabler/icons-react-native/IconMapPin';
import IconStarFilled from '@tabler/icons-react-native/IconStarFilled';

import { FadeIn } from '@/components/ui/FadeIn';
import { Figure } from '@/components/ui/Figure';
import { RidePricingLine, RideStatusBadge } from '@/components/rides/RideStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { directionLabel } from '@/constants/miet';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import type { RideListItem } from '@/types/rides';
import { distanceParts } from '@/utils/route';
import { formatDepartureTime, formatRideRoute } from '@/utils/rides';

type RideMatchDisplay = {
  startKm: number | null;
  endKm: number | null;
  score?: number | null;
  reasons?: string[];
  estimatedDetourKm?: number | null;
  detourEstimateLabel?: string | null;
};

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
  const { organization } = useAuth();
  const driverName = ride.driver?.full_name ?? 'Driver';
  const driverFirstName = driverName.split(' ')[0] || 'Driver';
  const hasRating = ride.driver != null && (ride.driver.rating_count ?? 0) > 0;
  const startDistance =
    matchInfo?.startKm != null ? distanceParts(Math.round(matchInfo.startKm * 1000)) : null;
  const endDistance =
    matchInfo?.endKm != null ? distanceParts(Math.round(matchInfo.endKm * 1000)) : null;
  const directionText = ride.direction ? directionLabel(ride.direction, organization?.name) : null;

  return (
    <FadeIn from="bottom" duration={300}>
      <Card
        title={formatRideRoute(ride.start_label, ride.end_label)}
        subtitle={subtitle}
        variant="elevated"
      >
        <View style={styles.headerRow}>
          {directionText ? (
            <View style={styles.directionBadge}>
              <Text style={styles.directionText} numberOfLines={2}>
                {directionText}
              </Text>
            </View>
          ) : null}
          <Text style={styles.time}>{formatDepartureTime(ride.departure_time)}</Text>
        </View>

        <View style={styles.pricingSection}>
          <RidePricingLine
            seatsAvailable={ride.seats_available}
            isFree={ride.is_free}
            pricePerKm={ride.price_per_km}
          />
        </View>

        <View style={styles.driverSection}>
          <DriverAvatar name={driverName} avatarUrl={ride.driver?.avatar_url ?? null} />
          <View style={styles.driverInfo}>
            <View style={styles.driverNameRow}>
              <Text style={styles.driverName}>{driverFirstName}</Text>
              {ride.driver?.identity_verified ? (
                <View style={styles.verifiedPill}>
                  <Text style={styles.verifiedPillText}>✓</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.ratingRow}>
              <IconStarFilled color={colors.tertiary.DEFAULT} size={16} />
              {hasRating ? (
                <Text style={styles.rating}>
                  <Figure size="hero">{(ride.driver?.rating_avg ?? 0).toFixed(1)}</Figure>
                  {' ('}
                  <Figure>{ride.driver?.rating_count ?? 0}</Figure>
                  {')'}
                </Text>
              ) : (
                <Text style={styles.rating}>No ratings yet</Text>
              )}
            </View>
          </View>
        </View>

        {matchInfo ? (
          <View style={styles.matchBlock}>
            <View style={styles.matchIconRow}>
              <IconMapPin color={colors.text.secondary} size={16} strokeWidth={2} />
              <Text style={styles.matchText}>
                {startDistance ? (
                  <>
                    ~<Figure>{startDistance.value}</Figure> {startDistance.unit} from your start
                  </>
                ) : (
                  'Start distance unknown'
                )}
              </Text>
            </View>
            <View style={styles.matchIconRow}>
              <IconFlag color={colors.text.secondary} size={16} strokeWidth={2} />
              <Text style={styles.matchText}>
                {endDistance ? (
                  <>
                    ~<Figure>{endDistance.value}</Figure> {endDistance.unit} from your destination
                  </>
                ) : (
                  'Destination distance unknown'
                )}
              </Text>
            </View>
            {typeof matchInfo.score === 'number' ? (
              <Text style={styles.matchScore}>
                Match score <Figure>{Math.round(matchInfo.score * 100)}</Figure>%
                {matchInfo.estimatedDetourKm != null ? (
                  <>
                    {' · ~'}
                    <Figure>{matchInfo.estimatedDetourKm.toFixed(1)}</Figure>
                    {' km endpoint deviation'}
                  </>
                ) : null}
              </Text>
            ) : null}
            {matchInfo.reasons?.slice(0, 2).map((reason) => (
              <Text key={reason} style={styles.matchReason}>
                • {reason}
              </Text>
            ))}
            <Text style={styles.matchNote}>
              {matchInfo.detourEstimateLabel ?? 'Approximate straight-line match — not exact navigation.'}
            </Text>
          </View>
        ) : null}

        {showStatus ? (
          <View style={styles.badgeRow}>
            <RideStatusBadge status={ride.status} />
          </View>
        ) : null}

        <View style={styles.actionsRow}>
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
              style={styles.secondaryAction}
            />
          ) : null}
        </View>
      </Card>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  directionBadge: {
    flexShrink: 1,
    maxWidth: '68%',
    backgroundColor: colors.brand.primarySoft,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  directionText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
  },
  time: {
    flexShrink: 0,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  pricingSection: {
    marginBottom: spacing.md,
  },
  driverSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.outline.light,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surface.containerLow,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.primarySoft,
  },
  avatarInitial: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.lg,
    color: colors.brand.primary,
  },
  driverInfo: {
    flex: 1,
    gap: 4,
  },
  driverNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  driverName: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  verifiedPill: {
    backgroundColor: colors.state.success,
    borderRadius: radius.full,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedPillText: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.xs,
    color: colors.text.inverse,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  rating: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.lg,
    color: colors.text.primary,
  },
  matchBlock: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.background,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.xs,
  },
  matchIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  matchText: {
    ...typography.caption,
    color: colors.text.secondary,
    flex: 1,
  },
  matchScore: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  matchReason: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  matchNote: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.xs,
    fontStyle: 'italic',
  },
  badgeRow: {
    marginTop: spacing.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  action: {
    flex: 1,
  },
  secondaryAction: {
    flex: 1,
  },
});
