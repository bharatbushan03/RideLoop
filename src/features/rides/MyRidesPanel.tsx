import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { RequestCard } from '@/components/rides/RequestCard';
import { TripCard } from '@/components/rides/TripCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useCancelRide,
  useCancelRideRequest,
  useDriverRequests,
  useDrivingRideItems,
  useRequestedRides,
  useRespondToRideRequest,
  useRevealRideContact,
  useStartRide,
} from '@/hooks/use-rides';
import { useMyRatings } from '@/hooks/use-ratings';
import type { RideFlowTabNavigationProp } from '@/navigation';
import type { RateRideParams, RatingScore } from '@/types/ratings';
import type {
  AcceptedPassenger,
  DriverRequestItem,
  DrivingRideItem,
  MyRideTab,
  RequestedRideItem,
  RideContact,
  RideListItem,
} from '@/types/rides';
import { rideTabCounts } from '@/utils/my-rides';
import { firstName, formatRideRoute } from '@/utils/rides';
import { isRatingEditable } from '@/utils/ratings';

type MyRidesPanelNavigationProp = RideFlowTabNavigationProp<'MyRides'>;

const TABS: { key: MyRideTab; label: string; tone: 'info' | 'warning' | 'success' | 'error' }[] = [
  { key: 'upcoming', label: 'Upcoming', tone: 'info' },
  { key: 'requests', label: 'Requests', tone: 'warning' },
  { key: 'completed', label: 'Completed', tone: 'success' },
  { key: 'cancelled', label: 'Cancelled', tone: 'error' },
];

const CONTACT_POLICY_NOTE =
  'This number is only for people on this ride. Don’t share it with anyone else.';

export function MyRidesPanel() {
  const navigation = useNavigation<MyRidesPanelNavigationProp>();
  const driving = useDrivingRideItems();
  const requested = useRequestedRides();
  const incoming = useDriverRequests();
  const cancelRide = useCancelRide();
  const cancelRequest = useCancelRideRequest();
  const respond = useRespondToRideRequest();
  const reveal = useRevealRideContact();
  const startRide = useStartRide();
  const myRatings = useMyRatings();

  const [tab, setTab] = useState<MyRideTab>('upcoming');
  const [revealed, setRevealed] = useState<Map<string, RideContact>>(new Map());
  const [revealingKey, setRevealingKey] = useState<string | null>(null);

  const drivingRides = driving.data ?? [];
  const requestedRides = requested.data ?? [];
  const incomingRequests = incoming.data ?? [];
  const sentRatings = myRatings.data ?? [];

  const isLoading =
    driving.isLoading || requested.isLoading || incoming.isLoading || myRatings.isLoading;
  const isError = driving.isError || requested.isError || incoming.isError || myRatings.isError;
  const error = driving.error ?? requested.error ?? incoming.error ?? myRatings.error;

  const refetchAll = () => {
    void driving.refetch();
    void requested.refetch();
    void incoming.refetch();
  };

  const counts = rideTabCounts({
    driving: drivingRides,
    requests: requestedRides,
    incoming: incomingRequests,
  });

  const showContact = (contact: RideContact) => {
    Alert.alert(
      contact.full_name ?? 'Contact details',
      `${contact.phone}\n${contact.email}\n\n${CONTACT_POLICY_NOTE}`,
    );
  };

  const handleReveal = async (key: string, rideId: string, riderId?: string) => {
    const cached = revealed.get(key);
    if (cached) {
      showContact(cached);
      return;
    }
    setRevealingKey(key);
    try {
      const contact = await reveal.mutateAsync({ rideId, riderId });
      if (!contact) {
        Alert.alert(
          'Contact unavailable',
          'Contact details are only shared after a seat request has been accepted.',
        );
        return;
      }
      setRevealed((prev) => new Map(prev).set(key, contact));
      showContact(contact);
    } catch (err) {
      Alert.alert(
        'Could not load contact details',
        err instanceof Error
          ? err.message
          : 'Check your connection and try again. Contact details are only shared after acceptance.',
      );
    } finally {
      setRevealingKey(null);
    }
  };

  const revealPassenger = (ride: DrivingRideItem) => (passenger: AcceptedPassenger) => {
    void handleReveal(
      `${ride.id}:${passenger.id ?? 'unknown'}`,
      ride.id,
      passenger.id ?? undefined,
    );
  };

  const revealDriver = (rideId: string) => () => {
    void handleReveal(`${rideId}:driver`, rideId);
  };

  const confirmCancelRide = (ride: RideListItem) => {
    Alert.alert(
      'Cancel this ride?',
      ride.status === 'in_progress'
        ? 'This ride has already started. Cancelling ends it for you and anyone with a seat. This cannot be undone.'
        : 'The ride will be removed from Find Ride and riders with accepted seats will lose them. This cannot be undone.',
      [
        { text: 'Keep ride', style: 'cancel' },
        {
          text: 'Cancel ride',
          style: 'destructive',
          onPress: () =>
            cancelRide.mutate(ride.id, {
              onError: (err: unknown) =>
                Alert.alert(
                  'Could not cancel ride',
                  err instanceof Error ? err.message : 'Check your connection and try again.',
                ),
            }),
        },
      ],
    );
  };

  const confirmCancelRequest = (request: RequestedRideItem) => {
    Alert.alert(
      'Cancel this request?',
      'Your request will be withdrawn and the driver will be notified.',
      [
        { text: 'Keep request', style: 'cancel' },
        {
          text: 'Cancel request',
          style: 'destructive',
          onPress: () =>
            cancelRequest.mutate(request.id, {
              onError: (err: unknown) =>
                Alert.alert(
                  'Could not cancel request',
                  err instanceof Error ? err.message : 'Check your connection and try again.',
                ),
            }),
        },
      ],
    );
  };

  const handleRespond = (request: DriverRequestItem, decision: 'accepted' | 'rejected') => {
    const riderFirstName = firstName(request.rider?.full_name ?? 'This rider');
    const action =
      decision === 'accepted'
        ? {
            title: 'Accept this request?',
            message: `One seat will be reserved for ${riderFirstName}.`,
            confirm: 'Accept request',
          }
        : {
            title: 'Decline this request?',
            message: `${riderFirstName} will be notified.`,
            confirm: 'Decline request',
          };

    Alert.alert(action.title, action.message, [
      { text: 'Go back', style: 'cancel' },
      {
        text: action.confirm,
        style: decision === 'accepted' ? 'default' : 'destructive',
        onPress: () =>
          respond
            .mutateAsync({ requestId: request.id, decision })
            .catch((err: unknown) =>
              Alert.alert(
                `Could not ${decision} the request`,
                err instanceof Error ? err.message : 'Check your connection and try again.',
              ),
            ),
      },
    ]);
  };

  const drivingActive = drivingRides.filter(
    (ride) => ride.status === 'active' || ride.status === 'in_progress',
  );
  const drivingCompleted = drivingRides.filter((ride) => ride.status === 'completed');
  const drivingCancelled = drivingRides.filter((ride) => ride.status === 'cancelled');

  const riderPending = requestedRides.filter((item) => item.status === 'pending');
  const riderUpcoming = requestedRides.filter(
    (item) =>
      item.status === 'accepted' &&
      (item.ride.status === 'active' || item.ride.status === 'in_progress'),
  );
  const riderCompleted = requestedRides.filter(
    (item) => item.status === 'accepted' && item.ride.status === 'completed',
  );
  const riderCancelled = requestedRides.filter(
    (item) => item.status === 'rejected' || item.status === 'cancelled',
  );

  const upcomingRides = [...drivingActive, ...riderUpcoming];
  const completedRides = [...drivingCompleted, ...riderCompleted];
  const cancelledRides = [...drivingCancelled, ...riderCancelled];
  const activeRiderId = riderUpcoming.find((item) => item.ride.status === 'in_progress')?.ride.id;

  useEffect(() => {
    if (activeRiderId) navigation.navigate('ActiveRide', { rideId: activeRiderId });
  }, [activeRiderId, navigation]);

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

  const asRideListItem = (item: RequestedRideItem): RideListItem => ({
    ...item.ride,
    driver: item.driver,
  });

  const rideLabelFor = (ride: RideListItem) => formatRideRoute(ride.start_label, ride.end_label);

  const openRate = (params: RateRideParams) => {
    navigation.navigate(routes.rateRide, params);
  };

  const ratingFor = (rideId: string, rateeId: string) =>
    sentRatings.find((rating) => rating.ride_id === rideId && rating.ratee_id === rateeId);

  /**
   * Rate / Edit rating / Rated button for a completed ride's counterpart.
   * Editing is available only while the bounded edit window is open.
   */
  const renderRateButton = (
    ride: RideListItem,
    rateeId: string,
    rateeName: string,
    isDriver: boolean,
  ) => {
    const rideLabel = rideLabelFor(ride);
    const existing = ratingFor(ride.id, rateeId);
    if (existing) {
      if (isRatingEditable(existing.editable_until)) {
        return (
          <Button
            label={`Edit rating (★ ${existing.score})`}
            variant="ghost"
            size="sm"
            onPress={() =>
              openRate({
                rideId: ride.id,
                ratingId: existing.id,
                rateeId,
                rateeName,
                rideLabel,
                isDriver,
                currentScore: existing.score as RatingScore,
                currentComment: existing.comment ?? '',
              })
            }
          />
        );
      }
      return (
        <Button
          label={`Rated ★ ${existing.score}`}
          variant="ghost"
          size="sm"
          disabled
          onPress={undefined}
        />
      );
    }
    return (
      <Button
        label="Rate"
        variant="secondary"
        size="sm"
        onPress={() =>
          openRate({ rideId: ride.id, ratingId: null, rateeId, rateeName, rideLabel, isDriver })
        }
      />
    );
  };

  const renderDrivingActions = (ride: DrivingRideItem) => (
    <>
      {ride.status === 'active' ? (
        <Button label="Ride details" variant="secondary" size="sm"
          onPress={() => navigation.navigate('ActiveRide', { rideId: ride.id })} />
      ) : null}
      {ride.status === 'active' ? (
        <Button
          label="Start ride"
          variant="success"
          size="sm"
          loading={startRide.isPending && startRide.variables === ride.id}
          onPress={() =>
            startRide.mutate(ride.id, {
              onSuccess: () => navigation.navigate('ActiveRide', { rideId: ride.id }),
              onError: (error) =>
                Alert.alert(
                  'Could not start ride',
                  error instanceof Error ? error.message : 'Try again.',
                ),
            })
          }
        />
      ) : (
        <Button
          label="Open live ride"
          variant="success"
          size="sm"
          onPress={() => navigation.navigate('ActiveRide', { rideId: ride.id })}
        />
      )}
      <Button
        label="Safety"
        variant="ghost"
        size="sm"
        onPress={() => navigation.navigate(routes.safetyCenter, { rideId: ride.id })}
      />
      <Button
        label="Edit"
        variant="secondary"
        size="sm"
        onPress={() => navigation.navigate(routes.editRide, { rideId: ride.id })}
      />
      <Button
        label="Cancel ride"
        variant="ghost"
        size="sm"
        loading={cancelRide.isPending && cancelRide.variables === ride.id}
        onPress={() => confirmCancelRide(ride)}
      />
    </>
  );

  const renderRiderActions = (item: RequestedRideItem) => (
    <>
      <Button label="Ride details" variant="secondary" size="sm"
        onPress={() => navigation.navigate('ActiveRide', { rideId: item.ride.id })} />
      <Button
        label="Safety"
        variant="ghost"
        size="sm"
        onPress={() => navigation.navigate(routes.safetyCenter, { rideId: item.ride.id })}
      />
      <Button
        label="Contact driver"
        variant="ghost"
        size="sm"
        loading={revealingKey === `${item.ride.id}:driver`}
        onPress={revealDriver(item.ride.id)}
      />
      <Button
        label="Cancel request"
        variant="ghost"
        size="sm"
        loading={cancelRequest.isPending && cancelRequest.variables === item.id}
        onPress={() => confirmCancelRequest(item)}
      />
    </>
  );

  const renderUpcoming = () => {
    if (upcomingRides.length === 0) {
      return (
        <EmptyState
          title="Nothing upcoming"
          description="Rides you drive and seats you book will show up here."
          actionLabel="Find a ride"
          onAction={() => navigation.navigate(routes.findRide)}
        />
      );
    }
    return upcomingRides.map((item) => (
      <View key={item.id} style={styles.item}>
        <TripCard
          ride={'passengers' in item ? item : asRideListItem(item)}
          passengers={'passengers' in item ? item.passengers : []}
          tone="info"
          pickupPoints={
            'passengers' in item ? item.pickupPoints : item.pickupPoint ? [item.pickupPoint] : []
          }
          onRevealPassengerContact={'passengers' in item ? revealPassenger(item) : undefined}
          revealingKey={revealingKey}
          actions={
            'passengers' in item ? (
              renderDrivingActions(item)
            ) : item.ride.status === 'active' ? (
              renderRiderActions(item)
            ) : item.ride.status === 'in_progress' ? (
              <>
                <Button
                  label="Open live ride"
                  variant="success"
                  size="sm"
                  onPress={() => navigation.navigate('ActiveRide', { rideId: item.ride.id })}
                />
                <Button
                  label="Safety"
                  variant="ghost"
                  size="sm"
                  onPress={() => navigation.navigate(routes.safetyCenter, { rideId: item.ride.id })}
                />
              </>
            ) : undefined
          }
        />
      </View>
    ));
  };

  const renderRequests = () => {
    const pendingIncoming = incomingRequests.filter((item) => item.status === 'pending');
    if (pendingIncoming.length === 0 && riderPending.length === 0) {
      return (
        <EmptyState
          title="No requests"
          description="Passenger requests and rides you have asked to join will appear here."
        />
      );
    }
    return (
      <>
        {pendingIncoming.map((request) => (
          <View key={request.id} style={styles.item}>
            <RequestCard
              request={request}
              tone="warning"
              pendingAction={
                respond.isPending && respond.variables?.requestId === request.id
                  ? respond.variables.decision
                  : null
              }
              onAccept={() => handleRespond(request, 'accepted')}
              onReject={() => handleRespond(request, 'rejected')}
            />
          </View>
        ))}
        {riderPending.map((item) => (
          <View key={item.id} style={styles.item}>
            <TripCard
              ride={asRideListItem(item)}
              tone="warning"
              badgeLabel="Pending"
              pickupPoints={item.pickupPoint ? [item.pickupPoint] : []}
              actions={
                <Button
                  label="Cancel request"
                  variant="ghost"
                  size="sm"
                  loading={cancelRequest.isPending && cancelRequest.variables === item.id}
                  onPress={() => confirmCancelRequest(item)}
                />
              }
            />
          </View>
        ))}
      </>
    );
  };

  const renderCompleted = () => {
    if (completedRides.length === 0) {
      return (
        <EmptyState
          title="No completed trips"
          description="Trips you have driven or joined will appear here."
        />
      );
    }
    return completedRides.map((item) =>
      'passengers' in item ? (
        <View key={item.id} style={styles.item}>
          <TripCard
            ride={item}
            tone="success"
            passengers={item.passengers}
            passengerActions={(passenger) =>
              passenger.id
                ? renderRateButton(item, passenger.id, passenger.full_name ?? 'Rider', true)
                : null
            }
          />
        </View>
      ) : (
        <View key={item.id} style={styles.item}>
          <TripCard
            ride={asRideListItem(item)}
            tone="success"
            actions={renderRateButton(
              asRideListItem(item),
              item.ride.driver_id,
              item.driver?.full_name ?? 'Driver',
              false,
            )}
          />
        </View>
      ),
    );
  };

  const renderCancelled = () => {
    if (cancelledRides.length === 0) {
      return (
        <EmptyState
          title="Nothing cancelled"
          description="Rides and requests that were cancelled will appear here."
        />
      );
    }
    return cancelledRides.map((item) => (
      <View key={item.id} style={styles.item}>
        <TripCard
          ride={'passengers' in item ? item : asRideListItem(item)}
          passengers={'passengers' in item ? item.passengers : []}
          tone="error"
          badgeLabel={
            'passengers' in item
              ? undefined
              : item.status === 'rejected'
                ? 'Rejected'
                : 'Cancelled'
          }
        />
      </View>
    ));
  };

  const renderTab = () => {
    switch (tab) {
      case 'upcoming':
        return renderUpcoming();
      case 'requests':
        return renderRequests();
      case 'completed':
        return renderCompleted();
      case 'cancelled':
        return renderCancelled();
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        My Rides
      </Text>
      <Text style={styles.subtitle}>Trips you are driving and rides you have requested.</Text>

      <SegmentedTabs
        options={TABS.map((option) => ({
          ...option,
          count: counts[option.key],
        }))}
        value={tab}
        onChange={setTab}
      />

      {renderTab()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
  },
  title: {
    ...typography.headline.md,
    color: colors.text.primary,
  },
  subtitle: {
    ...typography.body.lg,
    color: colors.text.secondary,
  },
  item: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
