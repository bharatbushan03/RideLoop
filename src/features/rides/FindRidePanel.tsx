import { useNavigation } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { LocationAutocomplete, MapLocationPicker } from '@/components/location';
import { DepartureSchedulePicker } from '@/components/rides/DepartureSchedulePicker';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StepPager } from '@/components/ui/StepPager';
import { colors } from '@/constants/colors';
import { directionDescription, directionLabel } from '@/constants/miet';
import { RIDE_SEARCH } from '@/constants/ride-search';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import type { RideFlowTabNavigationProp } from '@/navigation';
import type { SelectedLocation } from '@/types/location';
import {
  buildSearchFilters,
  validateSearchDraft,
  type SearchDraftErrors,
} from '@/utils/ride-search';
import { defaultDepartureSchedule, locationFromRide } from '@/utils/ride-validation';

const FIND_STEPS = ['Where are you traveling?', 'Route details', 'Departure'] as const;

export function FindRidePanel() {
  const navigation = useNavigation<RideFlowTabNavigationProp<'Find'>>();
  const { organization: org } = useAuth();
  const [direction, setDirection] = useState<'to_miet' | 'from_miet' | null>(null);
  const [start, setStart] = useState<SelectedLocation | null>(null);
  const [end, setEnd] = useState<SelectedLocation | null>(null);
  const [openingSchedule] = useState(defaultDepartureSchedule);
  const [departureDate, setDepartureDate] = useState(openingSchedule.date);
  const [departureTime, setDepartureTime] = useState(openingSchedule.time);
  const [errors, setErrors] = useState<SearchDraftErrors>({});
  const [showMap, setShowMap] = useState(false);
  const [step, setStep] = useState(0);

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
      setEnd(organizationHub);
      setStart((current) => (current?.placeId === organizationHub.placeId ? null : current));
    } else if (direction === 'from_miet') {
      setStart(organizationHub);
      setEnd((current) => (current?.placeId === organizationHub.placeId ? null : current));
    }
  }, [direction, organizationHub]);

  const clearFieldError = (field: keyof SearchDraftErrors) => {
    setErrors((current) => {
      if (!current[field]) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const chooseDirection = (next: 'to_miet' | 'from_miet') => {
    setDirection(next);
    clearFieldError('start');
    clearFieldError('end');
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
    const draftErrors = validateSearchDraft({ start, end, departureDate, departureTime });
    const routeErrors: SearchDraftErrors = {};
    if (draftErrors.start) {
      routeErrors.start = draftErrors.start;
    }
    if (draftErrors.end) {
      routeErrors.end = draftErrors.end;
    }
    setErrors(routeErrors);
    if (routeErrors.start || routeErrors.end) {
      return;
    }
    setStep(2);
  };

  const handleSearch = () => {
    const draftErrors = validateSearchDraft({ start, end, departureDate, departureTime });
    setErrors(draftErrors);
    if (draftErrors.start || draftErrors.end) {
      setStep(1);
    }
    if (Object.keys(draftErrors).length > 0 || !direction || !start || !end) {
      return;
    }

    const filters = buildSearchFilters(
      { start, end, departureDate, departureTime },
      null,
      RIDE_SEARCH.defaultRadiusKm,
      RIDE_SEARCH.defaultSort,
    );
    if (!filters) {
      setErrors((current) => ({
        ...current,
        date: 'That day has no remaining departure time.',
      }));
      return;
    }

    navigation.navigate(routes.searchResults, {
      filters,
      direction,
      startLabel: start.label,
      endLabel: end.label,
      departureDate,
    });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>Find a Carpool</Text>
      <StepPager
        step={step}
        titles={FIND_STEPS}
        onBack={() => setStep((current) => Math.max(0, current - 1))}
      >
        {step === 0 ? (
          <Card variant="elevated">
            <Text style={styles.subtitle}>
              {organizationHub
                ? `Connect with drivers traveling to or from ${organizationHub.label}.`
                : 'Your organization has no transportation hub configured yet.'}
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
            {direction && organizationHub ? (
              <View style={styles.directionNoteContainer}>
                <Text style={styles.directionNote} numberOfLines={3}>
                  {direction === 'to_miet'
                    ? directionDescription('to_miet', organizationName)
                    : directionDescription('from_miet', organizationName)}
                </Text>
              </View>
            ) : null}
            {errors.start && !organizationHub ? (
              <Text style={styles.error}>{errors.start}</Text>
            ) : null}
          </Card>
        ) : null}

        {step === 1 && direction ? (
          <Card variant="elevated">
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
              style={styles.mapButton}
            />
            {showMap ? (
              <MapLocationPicker
                start={start}
                destination={end}
                onStartChange={(location) => {
                  setStart(location);
                  clearFieldError('start');
                }}
                onDestinationChange={(location) => {
                  setEnd(location);
                  clearFieldError('end');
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
                  placeholder="Where are you leaving from?"
                  variant="start"
                  value={start}
                  onChange={(location) => {
                    setStart(location);
                    clearFieldError('start');
                  }}
                  errorText={errors.start}
                />
                <View style={styles.fieldGap}>
                  <Input
                    label="Destination"
                    value={hubLabel}
                    editable={false}
                    helperText={`Fixed destination for ${directionLabel('to_miet', organizationName)}.`}
                  />
                </View>
              </>
            ) : (
              <>
                <Input
                  label="Starting Point"
                  value={hubLabel}
                  editable={false}
                  helperText={`Fixed starting point for ${directionLabel('from_miet', organizationName)}.`}
                />
                <View style={styles.fieldGap}>
                  <LocationAutocomplete
                    label="Destination"
                    placeholder="Where are you headed?"
                    variant="destination"
                    value={end}
                    onChange={(location) => {
                      setEnd(location);
                      clearFieldError('end');
                    }}
                    errorText={errors.end}
                  />
                </View>
              </>
            )}
            <Button
              label="Continue"
              fullWidth
              onPress={continueRoute}
              style={styles.searchButton}
            />
          </Card>
        ) : null}

        {step === 2 ? (
          <Card variant="elevated">
            <DepartureSchedulePicker
              date={departureDate}
              time={departureTime}
              onDateChange={(value) => {
                setDepartureDate(value);
                clearFieldError('date');
              }}
              onTimeChange={(value) => {
                setDepartureTime(value);
                clearFieldError('time');
              }}
              dateError={errors.date}
              timeError={errors.time}
              allowPastTime
              helperText="The calendar opens on today. The clock starts 3 hours ahead. Search covers any time that day."
            />
            <Button
              label="Search rides"
              fullWidth
              size="lg"
              onPress={handleSearch}
              style={styles.searchButton}
            />
          </Card>
        ) : null}
      </StepPager>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
  },
  kicker: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.accent,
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
    gap: spacing.md,
    marginTop: spacing.md,
  },
  directionButton: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  directionNoteContainer: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.brand.primarySoft,
    borderRadius: radius.lg,
  },
  directionNote: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  fieldGap: {
    marginTop: spacing.md,
  },
  mapButton: {
    marginBottom: spacing.md,
  },
  searchButton: {
    marginTop: spacing.lg,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
    marginTop: spacing.md,
  },
});
