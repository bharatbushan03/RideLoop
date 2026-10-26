import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DriverAvatar } from '@/components/rides/RideCard';
import { LocationAutocomplete } from '@/components/location/LocationAutocomplete';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useRequestRide, useSetRideRequestPickup } from '@/hooks/use-rides';
import { useAuth } from '@/lib/auth-provider';
import { trackEvent } from '@/services/analytics';
import type { RootStackParamList } from '@/navigation';
import type { RequestSeatParams } from '@/types/rides';
import type { SelectedLocation } from '@/types/location';
import { buildRequestSummary } from '@/utils/ride-requests';

type RequestSeatPanelProps = {
  params: RequestSeatParams;
};

type RequestSeatNavigationProp = NativeStackNavigationProp<RootStackParamList>;

export function RequestSeatPanel({ params }: RequestSeatPanelProps) {
  const navigation = useNavigation<RequestSeatNavigationProp>();
  const { profile, organization } = useAuth();
  const { ride } = params;
  const [requestError, setRequestError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [pickup, setPickup] = useState<SelectedLocation | null>(null);
  const requestRide = useRequestRide();
  const setRequestPickup = useSetRideRequestPickup();

  const summary = buildRequestSummary(ride, ride.driver, profile, organization?.name);

  useEffect(() => {
    trackEvent('ride_viewed', { context: 'request' });
  }, []);

  const handleConfirm = async () => {
    setRequestError(null);
    try {
      const request = await requestRide.mutateAsync(ride.id);
      if (pickup) {
        try {
          await setRequestPickup.mutateAsync({
            requestId: request.id,
            pickup: {
              label: pickup.label,
              latitude: pickup.latitude,
              longitude: pickup.longitude,
            },
          });
        } catch {
          setRequestError(
            'Your seat request was sent, but the custom pickup could not be saved. The ride start will be used instead.',
          );
        }
      }
      setSubmitted(true);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Could not send ride request.');
    }
  };

  if (submitted) {
    return (
      <View style={styles.container}>
        <Text style={styles.title} accessibilityRole="header">
          Request sent
        </Text>
        <Text style={styles.subtitle}>
          Your seat request for {summary.routeLabel} is pending. The driver will accept or decline
          it — you will see the result in My Rides.
        </Text>
        {requestError ? <Text style={styles.error}>{requestError}</Text> : null}
        <Button
          label="View my rides"
          fullWidth
          onPress={() => navigation.navigate(routes.tabs, { screen: routes.myRides })}
        />
        <Button
          label="Keep browsing"
          variant="secondary"
          fullWidth
          onPress={() => navigation.goBack()}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Request a seat
      </Text>
      <Text style={styles.subtitle}>
        Review the trip and driver before confirming. Driver contact details are only shared after
        your request is accepted.
      </Text>

      <Card title="Trip">
        {summary.directionLabel ? (
          <Text style={styles.direction} numberOfLines={2}>
            {summary.directionLabel}
          </Text>
        ) : null}
        <Text style={styles.route}>{summary.routeLabel}</Text>
        <Text style={styles.row}>{summary.departureLabel}</Text>
        <Text style={styles.row}>{summary.seatsLabel}</Text>
        <Text style={styles.row}>{summary.priceLabel}</Text>
      </Card>

      <Card title="Pickup point">
        <Text style={styles.row}>
          Optional: choose a pickup point along the driver's route. If you leave this blank, the
          ride's start point will be used.
        </Text>
        <LocationAutocomplete
          label="Custom pickup point"
          placeholder="Search for your pickup point"
          variant="pickup"
          value={pickup}
          onChange={setPickup}
        />
      </Card>

      <Card title="Driver">
        <View style={styles.personRow}>
          <DriverAvatar name={summary.driverName} avatarUrl={ride.driver?.avatar_url ?? null} />
          <View style={styles.personInfo}>
            <Text style={styles.personName}>{summary.driverFirstName}</Text>
            <Text style={styles.row}>{summary.driverRatingLabel}</Text>
            <Text style={styles.row}>
              {summary.driverVerified ? 'Identity verified' : 'Not identity-verified'}
            </Text>
          </View>
        </View>
      </Card>

      <Card title="You (rider)">
        <View style={styles.personRow}>
          <DriverAvatar name={summary.riderName} avatarUrl={profile?.avatar_url ?? null} />
          <View style={styles.personInfo}>
            <Text style={styles.personName}>{summary.riderFirstName}</Text>
            <Text style={styles.row}>{summary.riderRatingLabel}</Text>
            <Text style={styles.row}>
              {summary.riderVerified ? 'Identity verified' : 'Not identity-verified'}
            </Text>
          </View>
        </View>
      </Card>

      {requestError ? <Text style={styles.error}>{requestError}</Text> : null}

      <Button
        label={
          requestRide.isPending || setRequestPickup.isPending
            ? 'Sending request…'
            : 'Confirm request'
        }
        fullWidth
        loading={requestRide.isPending || setRequestPickup.isPending}
        onPress={() => void handleConfirm()}
      />
      <Text style={styles.privacyNote}>
        Note: a request does not reserve a seat. The driver reserves it when they accept.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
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
  direction: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
    marginBottom: spacing.xs,
  },
  route: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
    marginBottom: spacing.xs,
  },
  row: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginTop: spacing.xxs,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  personInfo: {
    flex: 1,
  },
  personName: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
  privacyNote: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    textAlign: 'center',
  },
});
