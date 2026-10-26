import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { SelectedLocationCard } from '@/components/location/SelectedLocationCard';
import { Input } from '@/components/ui/Input';
import { ScrollView } from 'react-native';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useLocationAutocomplete } from '@/hooks/use-location-autocomplete';
import type { SelectedLocation } from '@/types/location';

type LocationAutocompleteProps = {
  label: string;
  placeholder?: string;
  variant?: 'start' | 'destination' | 'pickup';
  value: SelectedLocation | null;
  onChange: (location: SelectedLocation | null) => void;
  errorText?: string;
  helperText?: string;
};

export function LocationAutocomplete({
  label,
  placeholder = 'Search for a place',
  variant = 'start',
  value,
  onChange,
  errorText,
  helperText,
}: LocationAutocompleteProps) {
  const {
    query,
    setQuery,
    predictions,
    isSearching,
    isResolving,
    error,
    search,
    resolveSelection,
    resetSession,
    isMock,
    isConfigured,
  } = useLocationAutocomplete();

  const displayError = errorText ?? error ?? undefined;
  const showSuggestions = !value && predictions.length > 0;

  const handleChangeText = (text: string) => {
    setQuery(text);
    if (value) {
      onChange(null);
    }
    void search(text);
  };

  const handleSelect = async (placeId: string, primaryText: string) => {
    try {
      const resolved = await resolveSelection({
        placeId,
        primaryText,
        secondaryText: '',
        description: primaryText,
      });
      onChange(resolved);
    } catch {
      // error surfaced via hook
    }
  };

  const handleClear = () => {
    onChange(null);
    setQuery('');
    resetSession();
  };

  if (value) {
    return (
      <View style={styles.container}>
        <SelectedLocationCard location={value} variant={variant} onClear={handleClear} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Input
        label={label}
        placeholder={placeholder}
        value={query}
        onChangeText={handleChangeText}
        autoCapitalize="words"
        errorText={displayError}
        helperText={
          helperText ??
          (isMock
            ? 'Using mock maps — development only.'
            : isConfigured
              ? 'Select a suggestion to validate coordinates.'
              : 'Enable mock mode for development.')
        }
      />

      {isSearching || isResolving ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={colors.brand.primary} />
          <Text style={styles.loadingText}>
            {isResolving ? 'Validating location…' : 'Searching places…'}
          </Text>
        </View>
      ) : null}

      {showSuggestions ? (
        <ScrollView style={styles.list}>
          {predictions.map((item) => (
            <Pressable
              key={item.placeId}
              style={styles.suggestion}
              onPress={() => void handleSelect(item.placeId, item.primaryText)}
              accessibilityRole="button"
              accessibilityLabel={`Select ${item.primaryText}`}
            >
              <Text style={styles.suggestionPrimary}>{item.primaryText}</Text>
              {item.secondaryText ? (
                <Text style={styles.suggestionSecondary}>{item.secondaryText}</Text>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  loadingText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  list: {
    maxHeight: 260,
    width: '100%',
  },
  suggestion: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.surface.border,
    marginBottom: spacing.xs,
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
});
