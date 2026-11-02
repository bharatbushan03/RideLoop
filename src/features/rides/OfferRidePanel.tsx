import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { LocationAutocomplete, MapLocationPicker, MapPreview } from '@/components/location';
import { DepartureSchedulePicker } from '@/components/rides/DepartureSchedulePicker';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StepPager } from '@/components/ui/StepPager';
import { colors } from '@/constants/colors';
import { directionDescription, directionLabel } from '@/constants/miet';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { useVehicles } from '@/hooks/use-vehicles';
import type { RideFlowTabNavigationProp, TabParamList } from '@/navigation';
import type { SelectedLocation } from '@/types/location';
import {
  buildCreateRideInput,
  defaultDepartureSchedule,
  hasRideDraftErrors,
  isDateInPast,
  isValidDateInput,
  isValidTimeInput,
  locationFromRide,
  parseDepartureDateTime,
  type RideDraftErrors,
  validateRideDraft,
} from '@/utils/ride-validation';

const OFFER_STEPS = [
  'Where are you traveling?',
  'Route details',
  'Departure',
  'Vehicle',
  'Seats & price',
] as const;

type OfferRidePanelNavigationProp = RideFlowTabNavigationProp<'Offer'>;
type OfferRideRouteProp = RouteProp<TabParamList, 'Offer'>;

export function OfferRidePanel() {
  const navigation = useNavigation<OfferRidePanelNavigationProp>();
  const route = useRoute<OfferRideRouteProp>();
  const { profile, organization: org } = useAuth();

  const [direction, setDirection] = useState<'to_miet' | 'from_miet' | null>(null);
  const [start, setStart] = useState<SelectedLocation | null>(null);
  const [destination, setDestination] = useState<SelectedLocation | null>(null);
  const [openingSchedule] = useState(defaultDepartureSchedule);
  const [departureDate, setDepartureDate] = useState(openingSchedule.date);
  const [departureTime, setDepartureTime] = useState(openingSchedule.time);
  const [seatsInput, setSeatsInput] = useState('3');
  const [isFree, setIsFree] = useState(false);
  const [priceInput, setPriceInput] = useState('');
  const [errors, setErrors] = useState<RideDraftErrors>({});
  const [showMap, setShowMap] = useState(false);
  const [step, setStep] = useState(0);

  const { data: vehicles = [], refetch: refetchVehicles } = useVehicles();
  const verifiedVehicles = useMemo(
    () => vehicles.filter((vehicle) => vehicle.verification_status === 'verified'),
    [vehicles],
  );
  const rejectedVehicleCount = useMemo(
    () => vehicles.filter((vehicle) => vehicle.verification_status === 'rejected').length,
    [vehicles],
  );
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const selectedVehicle =
    verifiedVehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? null;

  useFocusEffect(
    useCallback(() => {
      void refetchVehicles();
    }, [refetchVehicles]),
  );

  useEffect(() => {
    if (selectedVehicleId && verifiedVehicles.some((vehicle) => vehicle.id === selectedVehicleId)) {
      return;
    }
    setSelectedVehicleId(verifiedVehicles[0]?.id ?? null);
  }, [selectedVehicleId, verifiedVehicles]);

  useEffect(() => {
    setSeatsInput(selectedVehicle?.category === '2_wheeler' ? '1' : '3');
  }, [selectedVehicle?.category]);

  const organizationHub = useMemo<SelectedLocation | null>(() => {
    if (org?.transport_hub_lat == null || org.transport_hub_lng == null) {
      return null;
    }

    return locationFromRide(
      org.id,
      org.transport_hub ?? org.name,
      org.transport_hub_lat,
      org.transport_hub_lng,
    );
  }, [org?.id, org?.name, org?.transport_hub, org?.transport_hub_lat, org?.transport_hub_lng]);
  const organizationName = org?.name ?? '';
  const hubLabel = organizationHub?.label ?? 'organization hub';

  // Update fixed endpoint when direction changes
  useEffect(() => {
    if (!organizationHub) {
      return;
    }

    if (direction === 'to_miet') {
      setDestination(organizationHub);
      setStart((current) => (current?.placeId === organizationHub.placeId ? null : current));
    } else if (direction === 'from_miet') {
      setStart(organizationHub);
      setDestination((current) => (current?.placeId === organizationHub.placeId ? null : current));
    }
  }, [direction, organizationHub]);

  const resetForm = useCallback(() => {
    setDirection(null);
    setStart(null);
    setDestination(null);
    const schedule = defaultDepartureSchedule();
    setDepartureDate(schedule.date);
    setDepartureTime(schedule.time);
    setSeatsInput('3');
    setIsFree(false);
    setPriceInput('');
    setErrors({});
    setShowMap(false);
    setStep(0);
  }, []);

  useEffect(() => {
    if (route.params?.reset) {
      resetForm();
      navigation.setParams({ reset: undefined });
    }
  }, [route.params?.reset, resetForm, navigation]);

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

  const handlePreview = async () => {
    if (!selectedVehicle) {
      return;
    }
    const organizationId = profile?.organization_id ?? undefined;

    const nextErrors = await validateRideDraft(
      {
        start,
        end: destination,
        startLabel: start?.label ?? '',
        departureDate,
        departureTime,
        seatsInput,
        isFree,
        priceInput,
        direction,
      },
      organizationId,
    );
    setErrors(nextErrors);

    if (hasRideDraftErrors(nextErrors)) {
      if (!direction || nextErrors.start?.includes('direction')) {
        setStep(0);
      } else if (nextErrors.start || nextErrors.end) {
        setStep(1);
      } else if (nextErrors.departureDate || nextErrors.departureTime) {
        setStep(2);
      }
      return;
    }

    const input = await buildCreateRideInput(
      {
        start,
        end: destination,
        startLabel: start?.label ?? '',
        departureDate,
        departureTime,
        seatsInput,
        isFree,
        priceInput,
        direction,
      },
      selectedVehicle?.make,
      selectedVehicle?.model,
      selectedVehicle?.plate_number,
    );

    navigation.navigate(routes.ridePreview, {
      startPlaceId: start?.placeId ?? '',
      startLabel: input.startLabel,
      startLat: input.startLat,
      startLng: input.startLng,
      endPlaceId: destination?.placeId ?? '',
      endLabel: input.endLabel,
      endLat: input.endLat,
      endLng: input.endLng,
      departureTime: input.departureTime,
      seatsAvailable: input.seatsAvailable,
      isFree: input.isFree,
      pricePerKm: input.pricePerKm ?? null,
      direction: input.direction,
      vehicleMake: input.vehicleMake ?? null,
      vehicleModel: input.vehicleModel ?? null,
      vehiclePlate: input.vehiclePlate ?? null,
    });
  };

  const chooseDirection = (next: 'to_miet' | 'from_miet') => {
    setDirection(next);
    clearError('start');
    clearError('end');
    if (!organizationHub) {
      setErrors((current) => ({
        ...current,
        start: 'Your organization has no transportation hub configured yet.',
      }));
      return;
    }
    setShowMap(false);
    setStep(1);
  };

  const continueRoute = () => {
    const routeErrors: RideDraftErrors = {};
    if (direction === 'to_miet' && !start) {
      routeErrors.start = 'Please select your starting location.';
    }
    if (direction === 'from_miet' && !destination) {
      routeErrors.end = 'Please select your destination.';
    }
    setErrors(routeErrors);
    if (routeErrors.start || routeErrors.end) {
      return;
    }
    setStep(2);
  };

  const continueDeparture = () => {
    const nextErrors: RideDraftErrors = {};
    if (!isValidDateInput(departureDate) || isDateInPast(departureDate)) {
      nextErrors.departureDate = 'Choose a departure date that has not passed.';
    } else if (
      !isValidTimeInput(departureTime) ||
      parseDepartureDateTime(departureDate, departureTime) === null
    ) {
      nextErrors.departureTime = 'Departure must be in the future.';
    }
    setErrors(nextErrors);
    if (nextErrors.departureDate || nextErrors.departureTime) {
      return;
    }
    setStep(3);
  };

  const adjustSeats = (delta: number) => {
    clearError('seats');
    const current = Number.parseInt(seatsInput, 10);
    const next = Number.isFinite(current) ? current + delta : delta > 0 ? 1 : 0;
    const maxSeats = selectedVehicle?.category === '2_wheeler' ? 1 : 6;
    setSeatsInput(String(Math.min(maxSeats, Math.max(1, next))));
  };

  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>Offer Ride</Text>
      <StepPager
        step={step}
        titles={OFFER_STEPS}
        onBack={() => setStep((current) => Math.max(0, current - 1))}
      >
        {step === 0 ? (
          <Card>
            <Text style={styles.subtitle}>
              {organizationHub
                ? `${hubLabel} is the fixed transportation hub for your organization.`
                : 'Your organization has no transportation hub configured yet.'}{' '}
              Choose a direction to publish a ride.
            </Text>
            <View style={styles.directionRow}>
              <Button
                label={directionLabel('to_miet', organizationName)}
                variant={direction === 'to_miet' ? 'primary' : 'secondary'}
                wrapLabel
                onPress={() => chooseDirection('to_miet')}
                style={styles.directionButton}
              />
              <Button
                label={directionLabel('from_miet', organizationName)}
                variant={direction === 'from_miet' ? 'primary' : 'secondary'}
                wrapLabel
                onPress={() => chooseDirection('from_miet')}
                style={styles.directionButton}
              />
            </View>
            {direction ? (
              <Text style={styles.directionNote} numberOfLines={3}>
                {direction === 'to_miet'
                  ? directionDescription('to_miet', organizationName)
                  : directionDescription('from_miet', organizationName)}
              </Text>
            ) : null}
            {errors.start && !organizationHub ? (
              <Text style={styles.error}>{errors.start}</Text>
            ) : null}
          </Card>
        ) : null}

        {step === 1 && direction ? (
          <Card>
            <Text style={styles.directionNote} numberOfLines={3}>
              {direction === 'to_miet'
                ? directionDescription('to_miet', organizationName)
                : directionDescription('from_miet', organizationName)}
            </Text>
            <Button
              label="Choose location on map"
              variant="secondary"
              fullWidth
              onPress={() => setShowMap(true)}
            />
            {showMap ? (
              <MapLocationPicker
                start={start}
                destination={destination}
                onStartChange={(location) => {
                  setStart(location);
                  clearError('start');
                }}
                onDestinationChange={(location) => {
                  setDestination(location);
                  clearError('end');
                }}
                onClose={() => setShowMap(false)}
                fixedEndpoint={
                  direction === 'to_miet'
                    ? 'destination'
                    : direction === 'from_miet'
                      ? 'start'
                      : null
                }
              />
            ) : null}

            {direction === 'to_miet' ? (
              <>
                <LocationAutocomplete
                  label="Starting Point"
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
                  <Input
                    label="Destination"
                    value={hubLabel}
                    editable={false}
                    helperText={`Fixed destination for rides ${directionLabel('to_miet', organizationName)}.`}
                  />
                </View>
              </>
            ) : (
              <>
                <Input
                  label="Starting Point"
                  value={hubLabel}
                  editable={false}
                  helperText={`Fixed starting point for rides ${directionLabel('from_miet', organizationName)}.`}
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
              </>
            )}

            {start && destination ? <MapPreview start={start} end={destination} /> : null}
            <Button label="Continue" fullWidth onPress={continueRoute} style={styles.stepButton} />
          </Card>
        ) : null}

        {step === 2 ? (
          <Card>
            <DepartureSchedulePicker
              date={departureDate}
              time={departureTime}
              onDateChange={(value) => {
                setDepartureDate(value);
                clearError('departureDate');
              }}
              onTimeChange={(value) => {
                setDepartureTime(value);
                clearError('departureTime');
              }}
              dateError={errors.departureDate}
              timeError={errors.departureTime}
              helperText="The calendar opens on today. The clock starts 3 hours ahead of now."
            />
            <Button
              label="Continue"
              fullWidth
              onPress={continueDeparture}
              style={styles.stepButton}
            />
          </Card>
        ) : null}

        {step === 3 ? (
          <Card>
            {verifiedVehicles.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.vehicleScroll}
              >
                {verifiedVehicles.map((vehicle) => (
                  <Pressable
                    key={vehicle.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedVehicle?.id === vehicle.id }}
                    onPress={() => setSelectedVehicleId(vehicle.id)}
                    style={[
                      styles.vehicleChip,
                      selectedVehicle?.id === vehicle.id && styles.vehicleChipSelected,
                    ]}
                  >
                    <Text style={styles.vehicleChipName} numberOfLines={1}>
                      {vehicle.make} {vehicle.model}
                    </Text>
                    <Text style={styles.vehicleChipPlate}>{vehicle.plate_number}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            {verifiedVehicles.length > 0 && rejectedVehicleCount > 0 ? (
              <Text style={styles.noVehicle}>
                Vehicles with a rejected RC are hidden and cannot be used to offer a ride.
              </Text>
            ) : null}
            {verifiedVehicles.length === 0 ? (
              <View style={styles.verifyVehicle}>
                <Text style={styles.noVehicle}>
                  {rejectedVehicleCount > 0
                    ? 'A vehicle with a rejected RC cannot be used to offer a ride. Verify another vehicle, or resubmit the RC.'
                    : 'Verify at least 1 vehicle before offering a ride.'}
                </Text>
                <Button
                  label="Verify a vehicle"
                  variant="primary"
                  size="sm"
                  onPress={() => navigation.navigate(routes.driverVerification)}
                />
              </View>
            ) : null}
            <Button
              label="Continue"
              fullWidth
              disabled={!selectedVehicle}
              onPress={() => setStep(4)}
              style={styles.stepButton}
            />
          </Card>
        ) : null}

        {step === 4 ? (
          <Card>
            {selectedVehicle?.category === '2_wheeler' ? (
              <Text style={styles.noVehicle}>2-wheelers have 1 seat available by default.</Text>
            ) : null}
            {selectedVehicle?.category !== '2_wheeler' ? (
              <Text style={styles.fieldLabel}>Seats available</Text>
            ) : null}
            {selectedVehicle?.category !== '2_wheeler' ? (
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
                    const maxSeats = selectedVehicle?.category === '2_wheeler' ? 1 : 6;
                    const parsed = Number.parseInt(value.replace(/[^0-9]/g, ''), 10);
                    setSeatsInput(
                      Number.isFinite(parsed) ? String(Math.min(maxSeats, parsed)) : '',
                    );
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
            ) : null}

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

            <Button
              label="Preview ride"
              fullWidth
              disabled={!selectedVehicle}
              onPress={() => void handlePreview()}
              style={styles.stepButton}
            />
            <Button
              label="View my driving rides"
              variant="ghost"
              fullWidth
              onPress={() => navigation.navigate(routes.myRides)}
            />
          </Card>
        ) : null}
      </StepPager>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  kicker: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.accent,
  },
  stepButton: {
    marginTop: spacing.lg,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  directionRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  directionButton: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  directionNote: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
    marginTop: spacing.md,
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
  vehicleScroll: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  vehicleChip: {
    width: 180,
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface.backgroundElevated,
    padding: spacing.md,
  },
  vehicleChipSelected: {
    borderColor: colors.brand.primary,
    backgroundColor: colors.brand.primarySoft,
  },
  vehicleChipName: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.sansSemiBold,
  },
  vehicleChipPlate: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    marginTop: spacing.xs,
  },
  noVehicle: {
    color: colors.text.tertiary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
  },
  verifyVehicle: { gap: spacing.sm },
});
