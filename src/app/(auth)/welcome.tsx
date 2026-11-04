import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/layout/BrandMark';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { PILOT_COPY } from '@/constants/app';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import type { AuthStackParamList } from '@/navigation';

type WelcomeScreenNavigationProp = NativeStackNavigationProp<AuthStackParamList, 'Welcome'>;

export default function WelcomeScreen() {
  const navigation = useNavigation<WelcomeScreenNavigationProp>();
  const { authError, clearAuthError } = useAuth();

  return (
    <Screen scroll>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.pilotBadge}>
            <View style={styles.pilotDot} />
            <Text style={styles.pilotLabel}>Closed pilot</Text>
          </View>
          <View style={styles.brandRow}>
            <BrandMark size={44} />
            <Text style={styles.brand}>GreenCommute</Text>
          </View>
          <Text style={styles.title}>{PILOT_COPY.welcomeTitle}</Text>
          <Text style={styles.subtitle}>{PILOT_COPY.welcomeBody}</Text>
        </View>

        <View style={styles.accessNote}>
          <Text style={styles.accessTitle}>Invite-only access</Text>
          <Text style={styles.accessText}>
            New members join with the email and invitation code from their administrator. After
            that, sign in with the same email and the password you created.
          </Text>
        </View>

        {authError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{authError.message}</Text>
            <Button label="Dismiss" variant="ghost" size="sm" onPress={clearAuthError} />
          </View>
        ) : null}

        <View style={styles.actions}>
          <Button
            label="Join with invite"
            fullWidth
            onPress={() => navigation.navigate(routes.signIn, { mode: 'invite' })}
          />
          <Button
            label="Sign in with password"
            variant="secondary"
            fullWidth
            onPress={() => navigation.navigate(routes.signIn, { mode: 'password' })}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing.xl,
    paddingTop: spacing.md,
  },
  header: {
    gap: spacing.sm,
  },
  pilotBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    backgroundColor: colors.brand.accentSoft,
  },
  pilotDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.brand.accent,
  },
  pilotLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  brand: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  title: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.xl,
    lineHeight: typography.size.xl * typography.lineHeight.snug,
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
    color: colors.text.secondary,
  },
  accessNote: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: 18,
    borderLeftWidth: 3,
    borderLeftColor: colors.brand.accent,
    backgroundColor: colors.surface.backgroundElevated,
  },
  accessTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  accessText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
    color: colors.text.secondary,
  },
  actions: {
    marginTop: 'auto',
    gap: spacing.sm,
  },
  errorBox: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: 12,
    backgroundColor: colors.state.errorSoft,
    borderWidth: 1,
    borderColor: colors.state.error,
  },
  errorText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
