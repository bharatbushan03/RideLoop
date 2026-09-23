import { useNavigation } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { LocationAutocomplete, MapLocationPicker } from '@/components/location';
import { RideCard } from '@/components/rides/RideCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { DIRECTION_LABELS, DIRECTION_DESCRIPTIONS, MIET_COLLEGE_LOCATION, MIET_COLLEGE_NAME } from '@/constants/miet';
import { RIDE_SEARCH, sortOptionLabel } from '@/constants/ride-search';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useSearchRides } from '@/hooks/use-rides';
import { useAuth } from '@/lib/auth-provider';
import type { RideFlowTabNavigationProp } from '@/src/navigation';
import type { SelectedLocation } from '@/types/location';
import type { RideSearchResult, RideSortOption } from '@/types/rides';
import {
  buildSearchFilters,
  validateSearchDraft,
  type SearchDraftErrors,
} from '@/utils/ride-search';
import { locationFromRide } from '@/utils/ride-validation';

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

function Chip({ label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function FindRidePanel() {
  const navigation = useNavigation<RideFlowTabNavigationProp<'Find'>>();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [direction, setDirection] = useState<'to_miet' | 'from_miet' | null>(null);
  const [start, setStart] = useState<SelectedLocation | null>(null);
  const [end, setEnd] = useState<SelectedLocation | null>(null);
  const [departureDate, setDepartureDate] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [windowMinutes, setWindowMinutes] = useState<number | null>(
    RIDE_SEARCH.defaultTimeWindowMinutes,
  );
  const [radiusKm, setRadiusKm] = useState<number>(RIDE_SEARCH.defaultRadiusKm);
  const [sortBy, setSortBy] = useState<RideSortOption>(RIDE_SEARCH.defaultSort);
  const [errors, setErrors] = useState<SearchDraftErrors>({});
  const [searchEnabled, setSearchEnabled] = useState(false);
  const [showMap, setShowMap] = useState(false);

  // MIET College location as a SelectedLocation
  const mietLocation: SelectedLocation = locationFromRide(
    'miet-college',
    MIET_COLLEGE_NAME,
    MIET_COLLEGE_LOCATION.latitude,
    MIET_COLLEGE_LOCATION.longitude,
  );

  // Update fixed endpoint when direction changes
  useEffect(() => {
    if (direction === 'to_miet') {
      setEnd(mietLocation);
    } else if (direction === 'from_miet') {
      setStart(mietLocation);
    }
  }, [direction]);

  const filters = useMemo(
    () =>
      buildSearchFilters(
        { start, end, departureDate, departureTime },
        windowMinutes,
        radiusKm,
        sortBy,
      ),
    [start, end, departureDate, departureTime, windowMinutes, radiusKm, sortBy],
  );

  const {
    data: rides,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useSearchRides(filters, searchEnabled, direction ?? undefined);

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

  const handleSearch = () => {
    const draftErrors = validateSearchDraft({ start, end, departureDate, departureTime });
    setErrors(draftErrors);
    if (Object.keys(draftErrors).length > 0) {
      setSearchEnabled(false);
      return;
    }
    setSearchEnabled(true);
    void refetch();
  };

  const handleRequest = (ride: RideSearchResult) => {
    if (ride.driver_id === userId) {
      Alert.alert('Own ride', 'You cannot request a seat on your own ride.');
      return;
    }
    navigation.navigate(routes.requestSeat, { ride });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Find a Carpool
      </Text>
      <Text style={styles.subtitle}>Connect with drivers traveling to or from MIET College.</Text>

      <Card title="Where are you traveling?">
        <View style={styles.directionRow}>
          <Button
            label={DIRECTION_LABELS.to_miet}
            variant={direction === 'to_miet' ? 'primary' : 'secondary'}
            fullWidth
            onPress={() => {
              setDirection('to_miet');
              clearFieldError('start');
              clearFieldError('end');
            }}
            style={styles.directionButton}
          />
          <Button
            label={DIRECTION_LABELS.from_miet}
            variant={direction === 'from_miet' ? 'primary' : 'secondary'}
            fullWidth
            onPress={() => {
              setDirection('from_miet');
              clearFieldError('start');
              clearFieldError('end');
            }}
            style={styles.directionButton}
          />
        </View>
        {direction && (
          <Text style={styles.directionNote}>
            {DIRECTION_DESCRIPTIONS[direction]}
          </Text>
        )}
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
              fixedEndpoint={direction === 'to_miet' ? 'destination' : direction === 'from_miet' ? 'start' : null}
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
                  value={MIET_COLLEGE_NAME}
                  editable={false}
                  helperText="MIET College is the fixed destination."
                />
              </View>
            </>
          ) : (
            <>
              <Input
                label="Starting Point"
                value={MIET_COLLEGE_NAME}
                editable={false}
                helperText="MIET College is the fixed starting point."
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
        </Card>
      )}

      <Card title="Departure">
        <Input
          label="Date"
          placeholder="YYYY-MM-DD"
          value={departureDate}
          onChangeText={(value) => {
            setDepartureDate(value);
            clearFieldError('date');
          }}
          errorText={errors.date}
          helperText="Required — the day you want to travel."
          autoCapitalize="none"
        />
        <Input
          label="Preferred time (optional)"
          placeholder="HH:MM"
          value={departureTime}
          onChangeText={(value) => {
            setDepartureTime(value);
            clearFieldError('time');
          }}
          errorText={errors.time}
          helperText="Leave blank to search the whole day."
          autoCapitalize="none"
        />
        <View style={styles.chipSection}>
          <Text style={styles.chipLabel}>Time window</Text>
          <View style={styles.chipRow}>
            {RIDE_SEARCH.timeWindowOptions.map((option) => (
              <Chip
                key={option.label}
                label={option.label}
                selected={windowMinutes === option.minutes}
                onPress={() => setWindowMinutes(option.minutes)}
              />
            ))}
          </View>
        </View>
      </Card>

      <Card title="Search options">
        <View style={styles.chipSection}>
          <Text style={styles.chipLabel}>Radius around start and destination</Text>
          <View style={styles.chipRow}>
            {RIDE_SEARCH.radiusOptions.map((option) => (
              <Chip
                key={option.km}
                label={option.label}
                selected={radiusKm === option.km}
                onPress={() => setRadiusKm(option.km)}
              />
            ))}
          </View>
        </View>
        <View style={styles.chipSection}>
          <Text style={styles.chipLabel}>Sort by</Text>
          <View style={styles.chipRow}>
            {RIDE_SEARCH.sortOptions.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={sortBy === option.value}
                onPress={() => setSortBy(option.value)}
              />
            ))}
          </View>
        </View>
      </Card>

      <Button
        label={isFetching ? 'Searching…' : 'Search rides'}
        fullWidth
        loading={isFetching && searchEnabled}
        onPress={handleSearch}
      />

      {!searchEnabled ? (
        <EmptyState
          title="Search for rides"
          description="Pick your direction, location, and date, then tap Search to see matching rides."
        />
      ) : isLoading ? (
        <LoadingState message="Searching available rides…" />
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'Could not load rides.'}
          onRetry={() => void refetch()}
        />
      ) : !rides?.length ? (
        <EmptyState
          title="No rides found"
          description="Try a wider time window or a larger search radius, or check back when drivers publish trips."
        />
      ) : (
        <View style={styles.results}>
          <Text style={styles.resultsCount}>
            {rides.length} ride{rides.length === 1 ? '' : 's'} available · sorted by{' '}
            {sortOptionLabel(sortBy).toLowerCase()}
          </Text>
          {rides.map((ride) => (
            <RideCard
              key={ride.id}
              ride={ride}
              matchInfo={{ startKm: ride.match.startKm, endKm: ride.match.endKm }}
              actionLabel="Request seat"
              onAction={() => handleRequest(ride)}
              secondaryActionLabel="Safety"
              onSecondaryAction={() => navigation.navigate(routes.safetyCenter, { ride })}
            />
          ))}
        </View>
      )}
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
    marginBottom: spacing.sm,
  },
  directionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  directionButton: {
    flex: 1,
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
  chipSection: {
    gap: spacing.xs,
  },
  chipLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.surface.borderStrong,
    backgroundColor: colors.surface.backgroundElevated,
  },
  chipSelected: {
    backgroundColor: colors.brand.primary,
    borderColor: colors.brand.primary,
  },
  chipText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  chipTextSelected: {
    color: colors.text.inverse,
  },
  results: {
    gap: spacing.lg,
    marginTop: spacing.sm,
  },
  resultsCount: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
});
