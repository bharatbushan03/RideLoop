import { StyleSheet, Text, View } from 'react-native';

import { RideCard } from '@/components/rides/RideCard';
import { RequestStatusBadge } from '@/components/rides/RideStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useCancelRide,
  useCancelRideRequest,
  useDrivingRides,
  useRequestedRides,
} from '@/hooks/use-rides';
import { formatRideRoute } from '@/utils/rides';

export function MyRidesPanel() {
  const driving = useDrivingRides();
  const requested = useRequestedRides();
  const cancelRide = useCancelRide();
  const cancelRequest = useCancelRideRequest();

  const isLoading = driving.isLoading || requested.isLoading;
  const isError = driving.isError || requested.isError;
  const error = driving.error ?? requested.error;

  const refetchAll = () => {
    void driving.refetch();
    void requested.refetch();
  };

  if (isLoading) {
    return <LoadingState message="Loading your rides…" />;
  }

  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Could not load your rides.'}
        onRetry={refetchAll}
      />
    );
  }

  const drivingRides = driving.data ?? [];
  const requestedRides = requested.data ?? [];
  const hasAny = drivingRides.length > 0 || requestedRides.length > 0;

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        My Rides
      </Text>
      <Text style={styles.subtitle}>Trips you are driving and rides you have requested.</Text>

      {!hasAny ? (
        <EmptyState
          title="No rides yet"
          description="Offer a trip with spare seats or request a seat on an active ride."
        />
      ) : null}

      <Card
        title="Driving"
        subtitle={`${drivingRides.length} trip${drivingRides.length === 1 ? '' : 's'}`}
      >
        {drivingRides.length === 0 ? (
          <Text style={styles.emptySection}>You have not published any rides.</Text>
        ) : (
          drivingRides.map((ride) => (
            <View key={ride.id} style={styles.item}>
              <RideCard ride={ride} showStatus />
              {ride.status === 'active' ? (
                <Button
                  label="Cancel ride"
                  variant="ghost"
                  size="sm"
                  loading={cancelRide.isPending}
                  onPress={() => void cancelRide.mutateAsync(ride.id)}
                />
              ) : null}
            </View>
          ))
        )}
      </Card>

      <Card
        title="Requested"
        subtitle={`${requestedRides.length} request${requestedRides.length === 1 ? '' : 's'}`}
      >
        {requestedRides.length === 0 ? (
          <Text style={styles.emptySection}>You have not requested any rides.</Text>
        ) : (
          requestedRides.map((item) => (
            <View key={item.id} style={styles.item}>
              <Text style={styles.requestRoute}>
                {formatRideRoute(item.ride.start_label, item.ride.end_label)}
              </Text>
              <RequestStatusBadge status={item.status} />
              <RideCard ride={{ ...item.ride, driver: item.driver }} showStatus />
              {item.status === 'pending' ? (
                <Button
                  label="Cancel request"
                  variant="ghost"
                  size="sm"
                  loading={cancelRequest.isPending}
                  onPress={() => void cancelRequest.mutateAsync(item.id)}
                />
              ) : null}
            </View>
          ))
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  item: {
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
  },
  emptySection: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.tertiary,
    marginTop: spacing.sm,
  },
  requestRoute: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
});
