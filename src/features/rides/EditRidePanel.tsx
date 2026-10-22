import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LocationAutocomplete, MapPreview } from '@/components/location';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useDrivingRides, useUpdateRide } from '@/hooks/use-rides';
import { useAuth } from '@/lib/auth-provider';
import type { RootStackParamList } from '@/navigation';
import type { SelectedLocation } from '@/types/location';
import {
  buildCreateRideInput,
  hasRideDraftErrors,
  locationFromRide,
  MAX_SEATS,
  splitDepartureTime,
  type RideDraftErrors,
  validateRideDraft,
} from '@/utils/ride-validation';
import { RidePilotGate } from '@/features/rides/RidePilotGate';

type EditRidePanelProps = {
  rideId: string;
};

type EditRideNavigationProp = NativeStackNavigationProp<RootStackParamList, 'EditRide'>;

export function EditRidePanel({ rideId }: EditRidePanelProps) {
  const navigation = useNavigation<EditRideNavigationProp>();
  const { profile } = useAuth();
  const { data: rides, isLoading, isError, error, refetch } = useDrivingRides();
  const updateRide = useUpdateRide();

  const ride = (rides ?? []).find((item) => item.id === rideId);

  const [start, setStart] = useState<SelectedLocation | null>(null);
  const [destination, setDestination] = useState<SelectedLocation | null>(null);
  const [departureDate, setDepartureDate] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [seatsInput, setSeatsInput] = useState('');
  const [isFree, setIsFree] = useState(false);
  const [priceInput, setPriceInput] = useState('');
  const [direction, setDirection] = useState<'to_miet' | 'from_miet' | null>(null);
  const [errors, setErrors] = useState<RideDraftErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [prefilled, setPrefilled] = useState(false);

  useEffect(() => {
    if (!ride || prefilled) {
      return;
    }
    const { date, time } = splitDepartureTime(ride.departure_time);
    setStart(
      locationFromRide(`ride-${ride.id}-start`, ride.start_label, ride.start_lat, ride.start_lng),
    );
    setDestination(
      locationFromRide(`ride-${ride.id}-end`, ride.end_label, ride.end_lat, ride.end_lng),
    );
    setDepartureDate(date);
    setDepartureTime(time);
    setSeatsInput(String(ride.seats_available));
    setIsFree(ride.is_free);
    setPriceInput(ride.price_per_km != null ? String(ride.price_per_km) : '');
    setDirection(ride.direction);
    setPrefilled(true);
  }, [ride, prefilled]);

  if (isLoading) {
    return <LoadingState message="Loading ride…" />;
  }

  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Could not load your ride.'}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!ride) {
    return (
      <EmptyState
        title="Ride not found"
        description="This ride could not be loaded. It may have been cancelled."
        actionLabel="Back to my rides"
        onAction={() => navigation.goBack()}
      />
    );
  }

  if (ride.status !== 'active') {
    return (
      <EmptyState
        title="Ride is no longer active"
        description={`This ride is ${ride.status}. Only active rides can be edited.`}
        actionLabel="Back to my rides"
        onAction={() => navigation.goBack()}
      />
    );
  }

  const clearError = (field: keyof RideDraftErrors) => {
    setErrors((current) => {
      if (!current[field]) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const adjustSeats = (delta: number) => {
    clearError('seats');
    const current = Number.parseInt(seatsInput, 10);
    const next = Number.isFinite(current) ? current + delta : delta > 0 ? 1 : 0;
    setSeatsInput(String(Math.min(MAX_SEATS, Math.max(1, next))));
  };

  const handleSave = async () => {
    setFormError(null);
    const nextErrors = await validateRideDraft(
      {
        start,
        end: destination,
        departureDate,
        departureTime,
        seatsInput,
        isFree,
        priceInput,
        direction,
      },
      profile?.organization_id ?? undefined,
    );
    setErrors(nextErrors);

    if (hasRideDraftErrors(nextErrors)) {
      return;
    }

    const input = await buildCreateRideInput({
      start,
      end: destination,
      departureDate,
      departureTime,
      seatsInput,
      isFree,
      priceInput,
      direction: direction!,
    });

    try {
      await updateRide.mutateAsync({ rideId: ride.id, input });
      navigation.goBack();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update the ride.');
    }
  };

  return (
    <RidePilotGate onGoToDriverVerification={() => navigation.goBack()}>
      <View style={styles.container}>
        <Text style={styles.title} accessibilityRole="header">
          Edit ride
        </Text>
        <Text style={styles.subtitle}>
          Update your published ride. Riders with pending requests will see the new details.
        </Text>

        <Card title="Route (A → B)">
          <LocationAutocomplete
            label="Start"
            placeholder="Where you leave from"
            variant="start"
            value={start}
            onChange={(location) => {
              setStart(location);
              clearError('start');
            }}
            errorText={errors.start}
          />
          <View style={styles.fieldGap}>
            <LocationAutocomplete
              label="Destination"
              placeholder="Where you are headed"
              variant="destination"
              value={destination}
              onChange={(location) => {
                setDestination(location);
                clearError('end');
              }}
              errorText={errors.end}
            />
          </View>

          {start && destination ? <MapPreview start={start} end={destination} /> : null}
        </Card>

        <Card title="Departure">
          <Input
            label="Date"
            placeholder="YYYY-MM-DD"
            value={departureDate}
            onChangeText={(value) => {
              setDepartureDate(value);
              clearError('departureDate');
            }}
            helperText="Local departure date, e.g. 2026-08-20."
            errorText={errors.departureDate}
            autoCapitalize="none"
            keyboardType="numbers-and-punctuation"
            maxLength={10}
          />
          <Input
            label="Time"
            placeholder="HH:MM"
            value={departureTime}
            onChangeText={(value) => {
              setDepartureTime(value);
              clearError('departureTime');
            }}
            helperText="24-hour local time, e.g. 08:30."
            errorText={errors.departureTime}
            autoCapitalize="none"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            containerStyle={styles.fieldGap}
          />
        </Card>

        <Card title="Seats & price">
          <Text style={styles.fieldLabel}>Seats available</Text>
          <View style={styles.seatsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease seats"
              onPress={() => adjustSeats(-1)}
              style={styles.seatButton}
            >
              <Text style={styles.seatButtonLabel}>−</Text>
            </Pressable>
            <Input
              label=""
              value={seatsInput}
              onChangeText={(value) => {
                setSeatsInput(value.replace(/[^0-9]/g, ''));
                clearError('seats');
              }}
              keyboardType="number-pad"
              maxLength={2}
              errorText={errors.seats}
              containerStyle={styles.seatsInput}
              textAlign="center"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Increase seats"
              onPress={() => adjustSeats(1)}
              style={styles.seatButton}
            >
              <Text style={styles.seatButtonLabel}>+</Text>
            </Pressable>
          </View>

          <View style={styles.toggleRow}>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: isFree }}
              onPress={() => {
                setIsFree((value) => !value);
                clearError('price');
              }}
              style={[styles.toggle, isFree && styles.toggleActive]}
            >
              <Text style={[styles.toggleLabel, isFree && styles.toggleLabelActive]}>
                Free ride
              </Text>
            </Pressable>
          </View>

          {!isFree ? (
            <Input
              label="Price per km (₹)"
              placeholder="12.00"
              value={priceInput}
              onChangeText={(value) => {
                setPriceInput(value.replace(',', '.'));
                clearError('price');
              }}
              keyboardType="decimal-pad"
              helperText="Total fare is paid by the rider to the driver — no in-app payments."
              errorText={errors.price}
              containerStyle={styles.fieldGap}
            />
          ) : null}
        </Card>

        {formError ? <Text style={styles.error}>{formError}</Text> : null}

        <Button
          label="Save changes"
          fullWidth
          loading={updateRide.isPending}
          onPress={() => void handleSave()}
        />
        <Button
          label="Cancel"
          variant="ghost"
          fullWidth
          disabled={updateRide.isPending}
          onPress={() => navigation.goBack()}
        />
      </View>
    </RidePilotGate>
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
  fieldGap: {
    marginTop: spacing.md,
  },
  fieldLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  seatsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  seatsInput: {
    flex: 1,
  },
  seatButton: {
    width: 48,
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.backgroundElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatButtonLabel: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size['2xl'],
    color: colors.brand.primary,
  },
  toggleRow: {
    marginTop: spacing.lg,
  },
  toggle: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.backgroundElevated,
  },
  toggleActive: {
    backgroundColor: colors.brand.primarySoft,
    borderColor: colors.brand.primary,
  },
  toggleLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  toggleLabelActive: {
    color: colors.brand.primary,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
