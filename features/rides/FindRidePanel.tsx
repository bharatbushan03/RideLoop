import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { RideCard } from '@/components/rides/RideCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useRequestRide, useSearchRides } from '@/hooks/use-rides';
import { useAuth } from '@/lib/auth-provider';
import { startOfTodayIso } from '@/utils/rides';

export function FindRidePanel() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [destination, setDestination] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [searchEnabled, setSearchEnabled] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  const filters = useMemo(
    () => ({
      destination: destination.trim() || undefined,
      departureFrom: departureDate.trim()
        ? new Date(`${departureDate.trim()}T00:00:00`).toISOString()
        : startOfTodayIso(),
    }),
    [destination, departureDate],
  );

  const { data: rides, isLoading, isError, error, refetch, isFetching } = useSearchRides(
    filters,
    searchEnabled,
  );
  const requestRide = useRequestRide();

  const handleSearch = () => {
    setSearchEnabled(true);
    void refetch();
  };

  const handleRequest = async (rideId: string, driverId: string) => {
    setRequestError(null);
    if (driverId === userId) {
      setRequestError('You cannot request your own ride.');
      return;
    }

    try {
      await requestRide.mutateAsync(rideId);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Could not send ride request.');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Find Ride
      </Text>
      <Text style={styles.subtitle}>
        Search active rides from the pilot database by route and departure date.
      </Text>

      <Input
        label="Destination or corridor"
        placeholder="e.g. Palo Alto"
        value={destination}
        onChangeText={setDestination}
        autoCapitalize="words"
        returnKeyType="search"
        onSubmitEditing={handleSearch}
      />

      <Input
        label="Earliest departure date"
        placeholder="YYYY-MM-DD"
        value={departureDate}
        onChangeText={setDepartureDate}
        helperText="Leave blank to search from today."
        autoCapitalize="none"
      />

      <Button
        label={isFetching ? 'Searching…' : 'Search rides'}
        fullWidth
        loading={isFetching && searchEnabled}
        onPress={handleSearch}
      />

      {requestError ? <Text style={styles.error}>{requestError}</Text> : null}

      {!searchEnabled ? (
        <EmptyState
          title="Search for rides"
          description="Enter a destination or corridor and tap Search to see available pilot rides."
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
          description="Try a different destination or date, or check back when drivers publish trips."
        />
      ) : (
        <View style={styles.results}>
          <Text style={styles.resultsCount}>
            {rides.length} ride{rides.length === 1 ? '' : 's'} available
          </Text>
          {rides.map((ride) => (
            <RideCard
              key={ride.id}
              ride={ride}
              actionLabel="Request seat"
              actionLoading={requestRide.isPending}
              onAction={() => void handleRequest(ride.id, ride.driver_id)}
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
  results: {
    gap: spacing.lg,
    marginTop: spacing.sm,
  },
  resultsCount: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
