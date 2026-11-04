import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Figure } from '@/components/ui/Figure';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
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
  const { data: rides, isLoading, isError, error, refetch } = useAdminRides();
  const deactivate = useAdminDeactivateRide();

  if (isLoading) {
    return <LoadingState message="Loading rides…" />;
  }

  if (isError) {
    return (
      <ErrorState
        message={
          error instanceof Error
            ? error.message
            : 'Could not load rides. Check your connection and try again.'
        }
        onRetry={() => void refetch()}
      />
    );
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
          deactivateLoading={
            deactivate.isPending && deactivate.variables?.rideId === ride.rideId
          }
          onDeactivate={(reason) => deactivate.mutateAsync({ rideId: ride.rideId, reason })}
        />
      ))}
    </View>
  );
}

type AdminRideCardProps = {
  ride: AdminRide;
  canDeactivate: boolean;
  deactivateLoading: boolean;
  onDeactivate: (reason: string) => Promise<unknown>;
};

function AdminRideCard({
  ride,
  canDeactivate,
  deactivateLoading,
  onDeactivate,
}: AdminRideCardProps) {
  const [actionError, setActionError] = useState<string | null>(null);

  const confirmDeactivate = (reason: string) => {
    Alert.alert(
      'Deactivate this ride?',
      'The ride will be removed from Find Ride and accepted riders will be notified.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: () => {
            setActionError(null);
            onDeactivate(reason).catch((err: unknown) => setActionError(errorText(err)));
          },
        },
      ],
    );
  };

  return (
    <Card
      title={`${ride.startLabel} → ${ride.endLabel}`}
      subtitle={`Driver: ${ride.driverName ?? 'unknown'} · ${new Date(ride.departureTime).toLocaleString()}`}
    >
      <View style={styles.badges}>
        {rowBadge(
          ride.status === 'active'
            ? 'success'
            : ride.status === 'in_progress'
              ? 'warning'
              : ride.status === 'cancelled'
                ? 'warning'
                : 'neutral',
          ride.status,
        )}
        {ride.isFree ? rowBadge('accent', 'Free') : null}
      </View>
      <Text style={styles.meta}>
        <Figure>{ride.seatsAvailable}</Figure> seat(s) available · <Figure>{ride.acceptedCount}</Figure>{' '}
        accepted ·{' '}
        {ride.pricePerKm != null ? (
          <>
            $<Figure>{ride.pricePerKm.toFixed(2)}</Figure>/km
          </>
        ) : (
          'no price'
        )}{' '}
        · created {new Date(ride.createdAt).toLocaleDateString()}
      </Text>

      {canDeactivate ? (
        <View style={styles.action}>
          <AdminReasonAction
            label="Deactivate ride"
            variant="danger"
            reasonPlaceholder="Reason (optional)"
            loading={deactivateLoading}
            onSubmit={confirmDeactivate}
          />
        </View>
      ) : null}

      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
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
