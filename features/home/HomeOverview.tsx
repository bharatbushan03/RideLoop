import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PILOT_COPY } from '@/constants/app';
import { colors } from '@/constants/colors';
import { env } from '@/lib/env';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAppStore } from '@/stores/app-store';
import { formatPilotLabel } from '@/utils/format';

export function HomeOverview() {
  const preferredRole = useAppStore((state) => state.preferredRole);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Badge label={formatPilotLabel(env.pilotName)} tone="accent" />
        <Text style={styles.title}>Home</Text>
        <Text style={styles.subtitle}>
          Your preferred role: {preferredRole === 'undecided' ? 'not set yet' : preferredRole}.
        </Text>
      </View>

      <Card title="Foundations ready" subtitle={PILOT_COPY.matchingComingSoon}>
        <View style={styles.checklist}>
          <Text style={styles.checkItem}>• Expo Router app shell</Text>
          <Text style={styles.checkItem}>• Supabase client + secure session storage</Text>
          <Text style={styles.checkItem}>• Design system + React Query + Zustand</Text>
          <Text style={styles.checkItem}>• Maps & notifications abstractions</Text>
        </View>
      </Card>

      <Card
        title="Out of scope for this build"
        subtitle="Ride matching, payments, chat, and background checks are intentionally deferred."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
  },
  header: {
    gap: spacing.sm,
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
    letterSpacing: typography.letterSpacing.tight,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
  },
  checklist: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  checkItem: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.relaxed,
  },
});
