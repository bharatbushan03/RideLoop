import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LocationAutocomplete, MapPreview } from '@/components/location';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useCreateRide } from '@/hooks/use-rides';
import { getMapsProviderLabel } from '@/services/maps';
import type { SelectedLocation } from '@/types/location';
import type { TabParamList } from '@/src/navigation';
import { parseDepartureInput } from '@/utils/rides';

type OfferRidePanelNavigationProp = BottomTabNavigationProp<TabParamList, 'Offer'>;

export function OfferRidePanel() {
  const navigation = useNavigation<OfferRidePanelNavigationProp>();
  const createRide = useCreateRide();

  const [start, setStart] = useState<SelectedLocation | null>(null);
  const [destination, setDestination] = useState<SelectedLocation | null>(null);
  const [departureInput, setDepartureInput] = useState('');
  const [seatsInput, setSeatsInput] = useState('3');
  const [isFree, setIsFree] = useState(false);
  const [priceInput, setPriceInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    setFormError(null);
    setSuccessMessage(null);

    if (!start) {
      setFormError('Select a validated start location.');
      return;
    }
    if (!destination) {
      setFormError('Select a validated destination.');
      return;
    }

    const departureTime = parseDepartureInput(departureInput);
    if (!departureTime) {
      setFormError('Enter a valid future departure time (e.g. 2026-08-15T09:00).');
      return;
    }

    const seats = Number.parseInt(seatsInput, 10);
    if (!Number.isFinite(seats) || seats < 1) {
      setFormError('Seats available must be at least 1.');
      return;
    }

    const pricePerKm = priceInput.trim() ? Number.parseFloat(priceInput) : null;
    if (!isFree && priceInput.trim() && (!Number.isFinite(pricePerKm) || pricePerKm! < 0)) {
      setFormError('Enter a valid price per km or mark the ride as free.');
      return;
    }

    try {
      await createRide.mutateAsync({
        startLabel: start.label,
        startLat: start.latitude,
        startLng: start.longitude,
        endLabel: destination.label,
        endLat: destination.latitude,
        endLng: destination.longitude,
        departureTime,
        seatsAvailable: seats,
        isFree,
        pricePerKm: isFree ? null : pricePerKm,
      });

      setSuccessMessage('Ride published. It will appear in Find Ride and My Rides.');
      setStart(null);
      setDestination(null);
      setDepartureInput('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not publish ride.');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Offer Ride
      </Text>
      <Text style={styles.subtitle}>
        Publish an A → B trip with spare seats. Locations must be selected from autocomplete so
        coordinates are validated by {getMapsProviderLabel()}.
      </Text>

      <Card title="Route (A → B)">
        <LocationAutocomplete
          label="Start"
          placeholder="Where you leave from"
          variant="start"
          value={start}
          onChange={setStart}
        />
        <View style={styles.fieldGap}>
          <LocationAutocomplete
            label="Destination"
            placeholder="Where you are headed"
            variant="destination"
            value={destination}
            onChange={setDestination}
          />
        </View>

        {start && destination ? <MapPreview start={start} end={destination} /> : null}
      </Card>

      <Card title="Trip details">
        <Input
          label="Departure time"
          placeholder="2026-08-15T09:00"
          value={departureInput}
          onChangeText={setDepartureInput}
          helperText="Use local time in ISO format."
          autoCapitalize="none"
        />
        <Input
          label="Seats available"
          value={seatsInput}
          onChangeText={setSeatsInput}
          keyboardType="number-pad"
          containerStyle={styles.fieldGap}
        />
        <View style={styles.toggleRow}>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: isFree }}
            onPress={() => setIsFree((value) => !value)}
            style={[styles.toggle, isFree && styles.toggleActive]}
          >
            <Text style={[styles.toggleLabel, isFree && styles.toggleLabelActive]}>Free ride</Text>
          </Pressable>
        </View>
        {!isFree ? (
          <Input
            label="Price per km (USD)"
            placeholder="0.45"
            value={priceInput}
            onChangeText={setPriceInput}
            keyboardType="decimal-pad"
            containerStyle={styles.fieldGap}
          />
        ) : null}
      </Card>

      {formError ? <Text style={styles.error}>{formError}</Text> : null}
      {successMessage ? <Text style={styles.success}>{successMessage}</Text> : null}

      <Button
        label="Publish ride"
        fullWidth
        loading={createRide.isPending}
        onPress={() => void handleSubmit()}
      />

      <Button
        label="View my driving rides"
        variant="ghost"
        fullWidth
        onPress={() => navigation.navigate(routes.myRides)}
      />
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
  fieldGap: {
    marginTop: spacing.md,
  },
  toggleRow: {
    marginTop: spacing.md,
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
  success: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.success,
  },
});
