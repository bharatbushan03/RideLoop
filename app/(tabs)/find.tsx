import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { usePlaceAutocomplete } from '@/hooks/use-place-autocomplete';

export default function FindRideScreen() {
  const { query, results, search, isMapsConfigured } = usePlaceAutocomplete();

  return (
    <Screen scroll>
      <Text style={styles.title}>Find a ride</Text>
      <Text style={styles.subtitle}>
        Search uses the Maps/Places abstraction. Live matching is deferred for this closed-pilot
        shell.
      </Text>

      <Input
        label="Where are you headed?"
        placeholder="Destination"
        value={query}
        onChangeText={search}
        helperText={
          isMapsConfigured
            ? 'Places stub active — swap in live Autocomplete when ready.'
            : 'Add EXPO_PUBLIC_GOOGLE_MAPS_API_KEY to enable Places lookups.'
        }
      />

      {results.length > 0 ? (
        <View style={styles.results}>
          {results.map((item) => (
            <View key={item.placeId} style={styles.resultRow}>
              <Text style={styles.resultPrimary}>{item.primaryText}</Text>
              <Text style={styles.resultSecondary}>{item.secondaryText}</Text>
            </View>
          ))}
        </View>
      ) : (
        <EmptyState
          title="No rides to show yet"
          description="Once matching ships, eligible driver trips along your corridor will appear here."
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
    marginBottom: spacing.xl,
  },
  results: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  resultRow: {
    padding: spacing.lg,
    borderRadius: 12,
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.xxs,
  },
  resultPrimary: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  resultSecondary: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.tertiary,
  },
});
