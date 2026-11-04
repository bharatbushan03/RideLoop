import { StyleSheet, Text, View } from 'react-native';

import { DriverAvatar } from '@/components/rides/RideCard';
import { RequestStatusBadge } from '@/components/rides/RideStatusBadge';
import { Button } from '@/components/ui/Button';
import { Figure } from '@/components/ui/Figure';
import { Card } from '@/components/ui/Card';
import { TAB_TONES, type TabTone } from '@/components/ui/SegmentedTabs';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { DriverRequestItem } from '@/types/rides';
import { firstName, formatDepartureTime, formatRideRoute } from '@/utils/rides';

type RequestCardProps = {
  request: DriverRequestItem;
  pendingAction?: 'accepted' | 'rejected' | null;
  onAccept?: () => void;
  onReject?: () => void;
  /** My Rides tab color. The card and status badge use this same color. */
  tone?: TabTone;
};

export function RequestCard({
  request,
  pendingAction = null,
  onAccept,
  onReject,
  tone,
}: RequestCardProps) {
  const riderName = request.rider?.full_name ?? 'Rider';
  const riderFirstName = firstName(riderName);
  const isPending = request.status === 'pending';
  const pageColor = tone ? TAB_TONES[tone] : null;

  return (
    <Card
      title={formatRideRoute(request.ride.start_label, request.ride.end_label)}
      style={
        pageColor
          ? { backgroundColor: pageColor.soft, borderColor: pageColor.solid }
          : undefined
      }
    >
      <View style={styles.riderRow}>
        <DriverAvatar name={riderName} avatarUrl={request.rider?.avatar_url ?? null} />
        <View style={styles.riderInfo}>
          <View style={styles.riderNameRow}>
            <Text style={styles.riderName}>{riderFirstName}</Text>
          </View>
          {(request.rider?.rating_count ?? 0) > 0 ? (
            <Text style={styles.meta}>
              <Figure>{(request.rider?.rating_avg ?? 0).toFixed(1)}</Figure>
              {' ('}
              <Figure>{request.rider?.rating_count ?? 0}</Figure>
              {')'}
            </Text>
          ) : (
            <Text style={styles.meta}>No ratings yet</Text>
          )}
        </View>
        <RequestStatusBadge status={request.status} tone={tone} />
      </View>

      <Text style={styles.meta}>Departs {formatDepartureTime(request.ride.departure_time)}</Text>
      <Text style={styles.meta}>
        <Figure>{request.ride.seats_available}</Figure> seat
        {request.ride.seats_available === 1 ? '' : 's'} left on this ride
      </Text>

      {isPending && onAccept && onReject ? (
        <View style={styles.actions}>
          <Button
            label="Accept"
            size="sm"
            loading={pendingAction === 'accepted'}
            disabled={pendingAction === 'rejected'}
            onPress={onAccept}
            style={styles.action}
          />
          <Button
            label="Decline"
            variant="secondary"
            size="sm"
            loading={pendingAction === 'rejected'}
            disabled={pendingAction === 'accepted'}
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
