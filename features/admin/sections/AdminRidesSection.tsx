import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminDeactivateRide, useAdminRides } from '@/hooks/use-admin';
import { AdminReasonAction, errorText, rowBadge } from '@/features/admin/shared';
import type { AdminRide } from '@/types/admin';

type AdminRidesSectionProps = {
  isAdmin: boolean;
};

export function AdminRidesSection({ isAdmin }: AdminRidesSectionProps) {
  const { data: rides, isLoading } = useAdminRides();
  const deactivate = useAdminDeactivateRide();

  if (isLoading) {
    return <LoadingState message="Loading rides…" />;
  }

  if (!rides?.length) {
    return <EmptyState title="No rides" description="No rides published yet." />;
  }

  return (
    <View style={styles.container}>
      {rides.map((ride) => (
        <AdminRideCard
          key={ride.rideId}
          ride={ride}
          canDeactivate={isAdmin && ride.status === 'active'}
          deactivateLoading={deactivate.isPending}
          error={deactivate.isError ? errorText(deactivate.error) : null}
          onDeactivate={(reason) => void deactivate.mutateAsync({ rideId: ride.rideId, reason })}
        />
      ))}
    </View>
  );
}

type AdminRideCardProps = {
  ride: AdminRide;
  canDeactivate: boolean;
  deactivateLoading: boolean;
  error: string | null;
  onDeactivate: (reason: string) => void;
};

function AdminRideCard({
  ride,
  canDeactivate,
  deactivateLoading,
  error,
  onDeactivate,
}: AdminRideCardProps) {
  return (
    <Card
      title={`${ride.startLabel} → ${ride.endLabel}`}
      subtitle={`Driver: ${ride.driverName ?? 'unknown'} · ${new Date(ride.departureTime).toLocaleString()}`}
    >
      <View style={styles.badges}>
        {rowBadge(
          ride.status === 'active'
            ? 'success'
            : ride.status === 'cancelled'
              ? 'warning'
              : 'neutral',
          ride.status,
        )}
        {ride.isFree ? rowBadge('accent', 'Free') : null}
      </View>
      <Text style={styles.meta}>
        {ride.seatsAvailable} seat(s) available · {ride.acceptedCount} accepted ·{' '}
        {ride.pricePerKm != null ? `$${ride.pricePerKm.toFixed(2)}/km` : 'no price'} · created{' '}
        {new Date(ride.createdAt).toLocaleDateString()}
      </Text>

      {canDeactivate ? (
        <View style={styles.action}>
          <AdminReasonAction
            label="Deactivate ride"
            variant="danger"
            reasonPlaceholder="Reason (optional)"
            loading={deactivateLoading}
            onSubmit={onDeactivate}
          />
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    marginTop: spacing.sm,
  },
  action: {
    marginTop: spacing.md,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
    marginTop: spacing.sm,
  },
});
