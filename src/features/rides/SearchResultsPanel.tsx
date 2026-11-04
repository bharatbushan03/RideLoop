import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { NoRidesAnimation } from '@/components/rides/NoRidesAnimation';
import { RideCard } from '@/components/rides/RideCard';
import { ErrorState } from '@/components/ui/ErrorState';
import { FadeIn } from '@/components/ui/FadeIn';
import { Figure } from '@/components/ui/Figure';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { sortOptionLabel } from '@/constants/ride-search';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useSearchRides } from '@/hooks/use-rides';
import { useAuth } from '@/lib/auth-provider';
import type { RootStackParamList } from '@/navigation';
import type { RideSearchResult, RideSearchResultsParams } from '@/types/rides';
import { isValidDateInput } from '@/utils/ride-validation';

type SearchResultsPanelProps = {
  params: RideSearchResultsParams;
};

function formatSearchDay(value: string): string {
  if (!isValidDateInput(value)) {
    return value;
  }
  const [year, month, day] = value.split('-').map((part) => Number.parseInt(part, 10));
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function SearchResultsPanel({ params }: SearchResultsPanelProps) {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList, 'SearchResults'>>();
  const { session } = useAuth();
  const userId = session?.user.id;
  const {
    data: rides,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useSearchRides(params.filters, true, params.direction);

  const handleRequest = (ride: RideSearchResult) => {
    if (ride.driver_id === userId) {
      Alert.alert('Own ride', 'You cannot request a seat on your own ride.');
      return;
    }
    navigation.navigate(routes.requestSeat, { ride });
  };

  if (isLoading || (isFetching && !rides)) {
    return <LoadingState message="Searching available rides…" />;
  }

  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Could not load rides.'}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!rides?.length) {
    return <NoRidesAnimation onChangeSearch={() => navigation.goBack()} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.route} accessibilityRole="header">
          {params.startLabel} → {params.endLabel}
        </Text>
        <Text style={styles.meta}>Any time on {formatSearchDay(params.departureDate)}</Text>
      </View>
      <View style={styles.resultsHeader}>
        <Text style={styles.resultsCount}>
          <Figure size="hero">{rides.length}</Figure> ride{rides.length === 1 ? '' : 's'} available
        </Text>
        <Text style={styles.resultsSort}>
          Sorted by {sortOptionLabel(params.filters.sortBy).toLowerCase()}
        </Text>
      </View>
      {rides.map((ride, index) => (
        <FadeIn key={ride.id} from="bottom" duration={300} delay={index * 50}>
          <RideCard
            ride={ride}
            matchInfo={ride.match}
            actionLabel="Request seat"
            onAction={() => handleRequest(ride)}
            secondaryActionLabel="Safety"
            onSecondaryAction={() => navigation.navigate(routes.safetyCenter, { ride })}
          />
        </FadeIn>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
  },
  route: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.xl,
    color: colors.text.primary,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  resultsCount: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  resultsSort: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.tertiary,
    flexShrink: 1,
    textAlign: 'right',
  },
});
