import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { LocationAutocomplete, MapLocationPicker, MapPreview } from '@/components/location';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { directionDescription, directionLabel } from '@/constants/miet';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { useVehicles } from '@/hooks/use-vehicles';
import { useDriverVerification } from '@/hooks/use-verification';
import type { DriverVerificationItem } from '@/types/verification';
import type { RideFlowTabNavigationProp, TabParamList } from '@/navigation';
import type { SelectedLocation } from '@/types/location';
import {
  buildCreateRideInput,
  hasRideDraftErrors,
  locationFromRide,
  type RideDraftErrors,
  validateRideDraft,
} from '@/utils/ride-validation';

type OfferRidePanelNavigationProp = RideFlowTabNavigationProp<'Offer'>;
type OfferRideRouteProp = RouteProp<TabParamList, 'Offer'>;

export function OfferRidePanel() {
  const navigation = useNavigation<OfferRidePanelNavigationProp>();
  const route = useRoute<OfferRideRouteProp>();
  const { profile, organization: org } = useAuth();

  const [direction, setDirection] = useState<'to_miet' | 'from_miet' | null>(null);
  const [start, setStart] = useState<SelectedLocation | null>(null);
  const [destination, setDestination] = useState<SelectedLocation | null>(null);
  const [departureDate, setDepartureDate] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [seatsInput, setSeatsInput] = useState('3');
  const [isFree, setIsFree] = useState(false);
  const [priceInput, setPriceInput] = useState('');
  const [errors, setErrors] = useState<RideDraftErrors>({});
  const [showMap, setShowMap] = useState(false);

  const { data: vehicles = [], refetch: refetchVehicles } = useVehicles();
  const { data: offerDocuments, refetch: refetchDocuments } = useDriverVerification();
  const insuranceItem = offerDocuments?.items.find((item) => item.type === 'insurance');
  const insuranceApproved = insuranceIsCurrent(insuranceItem);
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
      void refetchDocuments();
    }, [refetchDocuments, refetchVehicles]),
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
    setDepartureDate('');
    setDepartureTime('');
    setSeatsInput('3');
    setIsFree(false);
    setPriceInput('');
    setErrors({});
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
    if (!selectedVehicle || (offerDocuments != null && !insuranceApproved)) {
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

  const adjustSeats = (delta: number) => {
    clearError('seats');
    const current = Number.parseInt(seatsInput, 10);
    const next = Number.isFinite(current) ? current + delta : delta > 0 ? 1 : 0;
    const maxSeats = selectedVehicle?.category === '2_wheeler' ? 1 : 6;
    setSeatsInput(String(Math.min(maxSeats, Math.max(1, next))));
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Offer Ride
      </Text>
      <Text style={styles.subtitle}>
        {organizationHub
          ? `${hubLabel} is the fixed transportation hub for your organization.`
          : 'Your organization has no transportation hub configured yet.'}{' '}
        Select your direction to publish a ride.
      </Text>

      <Card title="Which direction are you traveling?">
        <View style={styles.directionRow}>
          <Button
            label={directionLabel('to_miet', organizationName)}
            variant={direction === 'to_miet' ? 'primary' : 'secondary'}
            wrapLabel
            onPress={() => {
              setDirection('to_miet');
              clearError('start');
              clearError('end');
            }}
            style={styles.directionButton}
          />
          <Button
            label={directionLabel('from_miet', organizationName)}
            variant={direction === 'from_miet' ? 'primary' : 'secondary'}
            wrapLabel
            onPress={() => {
              setDirection('from_miet');
              clearError('start');
              clearError('end');
            }}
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
      </Card>

      {direction && (
        <Card title="Route details">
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
        </Card>
      )}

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

      <Card title="Choose vehicle">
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
        {verifiedVehicles.length > 0 && offerDocuments && !insuranceApproved ? (
          <View style={styles.verifyVehicle}>
            <Text style={styles.noVehicle}>{insuranceOfferMessage(insuranceItem)}</Text>
            <Button
              label="Submit insurance"
              variant="primary"
              size="sm"
              onPress={() => navigation.navigate(routes.driverVerification)}
            />
          </View>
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
      </Card>

      <Card title="Seats & price">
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
      </Card>

      <Button
        label="Preview ride"
        fullWidth
        disabled={!selectedVehicle || (offerDocuments != null && !insuranceApproved)}
        onPress={handlePreview}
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

function insuranceIsCurrent(item: DriverVerificationItem | undefined): boolean {
  if (!item || item.status !== 'verified') {
    return false;
  }
  if (!item.expiresAt) {
    return true;
  }
  return new Date(item.expiresAt).getTime() > Date.now();
}

function insuranceOfferMessage(item: DriverVerificationItem | undefined): string {
  if (item?.status === 'pending') {
    return 'Your insurance document is still waiting for admin approval. This vehicle RC is already approved.';
  }
  if (item?.status === 'rejected') {
    return 'Your insurance document was rejected. Submit it again before offering a ride.';
  }
  if (item?.status === 'expired' || (item?.status === 'verified' && !insuranceIsCurrent(item))) {
    return 'Your insurance document has expired. Submit a current policy before offering a ride.';
  }
  return 'Submit your insurance document and wait for admin approval before offering a ride. This vehicle RC is already approved.';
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
  directionRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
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