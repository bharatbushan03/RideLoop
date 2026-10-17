import { StyleSheet, Text, View } from 'react-native';

import { DriverAvatar } from '@/components/rides/RideCard';
import { RequestStatusBadge } from '@/components/rides/RideStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { DriverRequestItem } from '@/types/rides';
import { firstName, formatDepartureTime, formatRating, formatRideRoute } from '@/utils/rides';

type RequestCardProps = {
  request: DriverRequestItem;
  responding?: boolean;
  onAccept?: () => void;
  onReject?: () => void;
};

export function RequestCard({ request, responding, onAccept, onReject }: RequestCardProps) {
  const riderName = request.rider?.full_name ?? 'Rider';
  const riderFirstName = firstName(riderName);
  const isPending = request.status === 'pending';

  return (
    <Card title={formatRideRoute(request.ride.start_label, request.ride.end_label)}>
      <View style={styles.riderRow}>
        <DriverAvatar name={riderName} avatarUrl={request.rider?.avatar_url ?? null} />
        <View style={styles.riderInfo}>
          <View style={styles.riderNameRow}>
            <Text style={styles.riderName}>{riderFirstName}</Text>
            {request.rider?.identity_verified ? (
              <View style={styles.verifiedPill}>
                <Text style={styles.verifiedPillText}>Identity verified</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.meta}>
            {formatRating(request.rider?.rating_avg ?? null, request.rider?.rating_count ?? null)}
          </Text>
        </View>
        <RequestStatusBadge status={request.status} />
      </View>

      <Text style={styles.meta}>Departs {formatDepartureTime(request.ride.departure_time)}</Text>
      <Text style={styles.meta}>
        {request.ride.seats_available} seat{request.ride.seats_available === 1 ? '' : 's'} left on
        this ride
      </Text>

      {isPending && onAccept && onReject ? (
        <View style={styles.actions}>
          <Button
            label={responding ? 'Working…' : 'Accept'}
            size="sm"
            loading={responding}
            onPress={onAccept}
            style={styles.action}
          />
          <Button
            label="Decline"
            variant="secondary"
            size="sm"
            loading={responding}
            onPress={onReject}
            style={styles.action}
          />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  riderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  riderInfo: {
    flex: 1,
    gap: 2,
  },
  riderNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  riderName: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  verifiedPill: {
    backgroundColor: colors.state.successSoft,
    borderRadius: 999,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  verifiedPillText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.state.success,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    marginTop: spacing.xxs,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  action: {
    flex: 1,
  },
});
