import { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DriverAvatar } from '@/components/rides/RideCard';
import { RidePricingLine, RideStatusBadge } from '@/components/rides/RideStatusBadge';
import { Badge, type BadgeProps } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TAB_TONES, type TabTone } from '@/components/ui/SegmentedTabs';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { AcceptedPassenger, RideListItem } from '@/types/rides';
import type { RidePickupPoint } from '@/types/live-ride';
import { firstName, formatDepartureTime, formatRating, formatRideRoute } from '@/utils/rides';

type TripCardProps = {
  ride: RideListItem;
  /** Accepted passengers — shown only when the user drives this ride. */
  passengers?: AcceptedPassenger[];
  /**
   * Contact-reveal actions per passenger. Keyed by request id so each button
   * knows which passenger it refers to. Driver-only, after acceptance.
   */
  onRevealPassengerContact?: (passenger: AcceptedPassenger) => void;
  /** `${rideId}:${passengerId}` of the contact button currently loading. */
  revealingKey?: string | null;
  /**
   * Extra per-passenger actions (e.g. rate/edit buttons on completed rides),
   * rendered after the contact button in each passenger row.
   */
  passengerActions?: (passenger: AcceptedPassenger) => ReactNode;
  pickupPoints?: RidePickupPoint[];
  actions?: ReactNode;
  /** My Rides tab color. The card and status badge use this same color. */
  tone?: TabTone;
  /** Shown instead of the ride status when the row is a request outcome. */
  badgeLabel?: string;
};

/**
 * Card for one of the user's trips (My Rides). Shows route, departure,
 * seats/pricing, ride status, the driver row (with verification + rating) and
 * — when the user is the driver with accepted passengers — those passengers,
 * each with a contact-reveal button that enforces the pilot safety policy
 * (contact details are only ever fetched on demand, never in lists).
 */
export function TripCard({
  ride,
  passengers = [],
  onRevealPassengerContact,
  revealingKey = null,
  passengerActions,
  pickupPoints = [],
  actions,
  tone,
  badgeLabel,
}: TripCardProps) {
  const [now, refreshClock] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => refreshClock(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const driverName = ride.driver?.full_name ?? 'Driver';
  const driverFirstName = firstName(driverName);
  const nextPickup = pickupPoints.find(
    (point) => !['picked_up', 'cancelled', 'skipped'].includes(point.pickup_status),
  );
  const pickupMinutes = nextPickup
    ? Math.max(0, Math.ceil((new Date(nextPickup.scheduled_pickup_at).getTime() - now) / 60_000))
    : null;
  const pageColor = tone ? TAB_TONES[tone] : null;
  const badgeTone: BadgeProps['tone'] | undefined = tone;

  return (
    <View
      style={[
        styles.card,
        pageColor && {
          backgroundColor: pageColor.soft,
          borderColor: pageColor.solid,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{formatRideRoute(ride.start_label, ride.end_label)}</Text>
      <Text style={styles.time}>Departs {formatDepartureTime(ride.departure_time)}</Text>
          {pickupPoints.length > 0 ? (
            <Text style={styles.pickupTime}>
              {nextPickup
                ? `Pickup ${nextPickup.pickup_label} · ${pickupMinutes === 0 ? 'now' : `in ${pickupMinutes} min`}`
                : 'All pickups complete'}
            </Text>
          ) : null}
        </View>
        {badgeLabel ? (
          <Badge label={badgeLabel} tone={badgeTone} />
        ) : (
          <RideStatusBadge status={ride.status} tone={badgeTone} />
        )}
      </View>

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
          </View>
          <Text style={styles.rating}>
            {formatRating(ride.driver?.rating_avg ?? null, ride.driver?.rating_count ?? null)}
          </Text>
        </View>
      </View>

      {passengers.length > 0 ? (
        <View style={styles.passengers}>
          <Text style={styles.passengersTitle}>
            {passengers.length} accepted seat{passengers.length === 1 ? '' : 's'}
          </Text>
          {passengers.map((passenger) => (
            <View key={passenger.requestId} style={styles.passengerRow}>
              <DriverAvatar
                name={passenger.full_name ?? 'Rider'}
                avatarUrl={passenger.avatar_url ?? null}
              />
              <View style={styles.passengerInfo}>
                <View style={styles.passengerNameRow}>
                  <Text style={styles.passengerName}>
                    {passenger.full_name ? firstName(passenger.full_name) : 'Rider'}
                  </Text>
                </View>
                <Text style={styles.rating}>
                  {formatRating(passenger.rating_avg ?? null, passenger.rating_count ?? null)}
                </Text>
              </View>
              {onRevealPassengerContact ? (
                <Button
                  label="Contact"
                  variant="ghost"
                  size="sm"
                  loading={revealingKey === `${ride.id}:${passenger.id ?? 'unknown'}`}
                  onPress={() => onRevealPassengerContact(passenger)}
                />
              ) : null}
              {passengerActions ? passengerActions(passenger) : null}
            </View>
          ))}
        </View>
      ) : null}

      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  time: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  pickupTime: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
  passengers: {
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  passengersTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  passengerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  passengerInfo: {
    flex: 1,
    gap: 2,
  },
  passengerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  passengerName: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
});
