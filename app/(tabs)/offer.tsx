import { StyleSheet, Text } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { EmptyState } from '@/components/ui/EmptyState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export default function OfferRideScreen() {
  return (
    <Screen>
      <Text style={styles.title}>Offer a ride</Text>
      <Text style={styles.subtitle}>
        Drivers will publish A→B trips with spare seats here. Matching is not enabled in this shell.
      </Text>
      <EmptyState
        title="Coming in the next milestone"
        description="Trip creation, seat count, departure window, and route corridor setup will land after the foundation pilot."
      />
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
  },
});
