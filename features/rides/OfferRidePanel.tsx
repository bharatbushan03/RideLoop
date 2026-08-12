import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { usePlaceAutocomplete } from '@/hooks/use-place-autocomplete';
import { useCreateRide } from '@/hooks/use-rides';
import { resolvePlaceCoordinates } from '@/services/rides';
import { isValidCoordinates, parseDepartureInput } from '@/utils/rides';

type LocationField = 'start' | 'end';

export function OfferRidePanel() {
  const router = useRouter();
  const createRide = useCreateRide();
  const startPlaces = usePlaceAutocomplete();
  const endPlaces = usePlaceAutocomplete();

  const [startLabel, setStartLabel] = useState('');
  const [endLabel, setEndLabel] = useState('');
  const [startPlaceId, setStartPlaceId] = useState<string | undefined>();
  const [endPlaceId, setEndPlaceId] = useState<string | undefined>();
  const [departureInput, setDepartureInput] = useState('');
  const [seatsInput, setSeatsInput] = useState('3');
  const [isFree, setIsFree] = useState(false);
  const [priceInput, setPriceInput] = useState('');
  const [activeField, setActiveField] = useState<LocationField | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const selectPlace = (field: LocationField, primaryText: string, placeId: string) => {
    if (field === 'start') {
      setStartLabel(primaryText);
      setStartPlaceId(placeId);
      startPlaces.search(primaryText);
    } else {
      setEndLabel(primaryText);
      setEndPlaceId(placeId);
      endPlaces.search(primaryText);
    }
    setActiveField(null);
  };

  const handleSubmit = async () => {
    setFormError(null);
    setSuccessMessage(null);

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

    const start = await resolvePlaceCoordinates(startLabel, startPlaceId);
    if (!start.ok) {
      setFormError(`Start: ${start.message}`);
      return;
    }

    const end = await resolvePlaceCoordinates(endLabel, endPlaceId);
    if (!end.ok) {
      setFormError(`Destination: ${end.message}`);
      return;
    }

    if (
      !isValidCoordinates(start.location.latitude, start.location.longitude) ||
      !isValidCoordinates(end.location.latitude, end.location.longitude)
    ) {
      setFormError('Valid coordinates are required. Connect live Maps before publishing rides.');
      return;
    }

    try {
      await createRide.mutateAsync({
        startLabel: start.label,
        startLat: start.location.latitude,
        startLng: start.location.longitude,
        endLabel: end.label,
        endLat: end.location.latitude,
        endLng: end.location.longitude,
        departureTime,
        seatsAvailable: seats,
        isFree,
        pricePerKm: isFree ? null : pricePerKm,
      });

      setSuccessMessage('Ride published. It will appear in Find Ride and My Rides.');
      setStartLabel('');
      setEndLabel('');
      setDepartureInput('');
      setStartPlaceId(undefined);
      setEndPlaceId(undefined);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not publish ride.');
    }
  };

  const activePlaces = activeField === 'start' ? startPlaces : activeField === 'end' ? endPlaces : null;

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Offer Ride
      </Text>
      <Text style={styles.subtitle}>
        Publish a trip with spare seats. Locations must resolve to real coordinates — no stub data
        is saved.
      </Text>

      <Card title="Route">
        <Input
          label="Start"
          placeholder="Where you leave from"
          value={startLabel}
          onChangeText={(text) => {
            setStartLabel(text);
            setStartPlaceId(undefined);
            setActiveField('start');
            void startPlaces.search(text);
          }}
          onFocus={() => setActiveField('start')}
        />
        <Input
          label="Destination"
          placeholder="Where you are headed"
          value={endLabel}
          onChangeText={(text) => {
            setEndLabel(text);
            setEndPlaceId(undefined);
            setActiveField('end');
            void endPlaces.search(text);
          }}
          onFocus={() => setActiveField('end')}
          containerStyle={styles.fieldGap}
        />

        {activePlaces && activePlaces.results.length > 0 ? (
          <View style={styles.suggestions}>
            {activePlaces.results.map((item) => (
              <Pressable
                key={item.placeId}
                style={styles.suggestionRow}
                onPress={() => selectPlace(activeField!, item.primaryText, item.placeId)}
              >
                <Text style={styles.suggestionPrimary}>{item.primaryText}</Text>
                <Text style={styles.suggestionSecondary}>{item.secondaryText}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {!startPlaces.isMapsConfigured ? (
          <Text style={styles.helper}>
            Maps API key required to resolve locations before publishing.
          </Text>
        ) : null}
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
        onPress={() => router.push(routes.myRides)}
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
  suggestions: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  suggestionRow: {
    padding: spacing.md,
    borderRadius: 10,
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.surface.border,
  },
  suggestionPrimary: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  suggestionSecondary: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: 2,
  },
  helper: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.sm,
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
