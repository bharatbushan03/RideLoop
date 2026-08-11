import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { colors } from '@/constants/colors';
import { env } from '@/lib/env';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export function ProfilePanel() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Profile</Text>
      <Text style={styles.subtitle}>
        Auth and profile editing will connect to Supabase once your project keys are configured.
      </Text>

      <Card title="Environment">
        <Text style={styles.meta}>App env: {env.appEnv}</Text>
        <Text style={styles.meta}>
          Supabase: {env.isConfigured ? 'configured' : 'placeholder values — update .env'}
        </Text>
        <Text style={styles.meta}>
          Google Maps: {env.googleMapsApiKey ? 'key present' : 'not set'}
        </Text>
      </Card>

      <EmptyState
        title="No signed-in profile yet"
        description="This closed pilot shell does not collect public sign-ups. Invite-only auth lands in a later milestone."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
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
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
});
