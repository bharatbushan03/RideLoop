import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BrandHeader } from '@/components/layout/BrandHeader';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PILOT_COPY } from '@/constants/app';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import type { AuthStackParamList } from '@/src/navigation';

type WelcomeScreenNavigationProp = NativeStackNavigationProp<AuthStackParamList, 'Welcome'>;

export default function WelcomeScreen() {
  const navigation = useNavigation<WelcomeScreenNavigationProp>();
  const { authError, clearAuthError, session, isProfileComplete } = useAuth();

  useEffect(() => {
    if (session && !isProfileComplete) {
      navigation.navigate(routes.createProfile);
    }
  }, [session, isProfileComplete, navigation]);

  return (
    <Screen scroll>
      <View style={styles.container}>
        <BrandHeader subtitle={PILOT_COPY.welcomeBody} />

        <View style={styles.heroBand}>
          <Text style={styles.heroLabel}>Closed pilot</Text>
          <Text style={styles.heroTitle}>{PILOT_COPY.welcomeTitle}</Text>
        </View>

        <Card
          title="Invite-only access"
          subtitle="Sign in with a one-time code sent to your phone or email. This verifies your contact — not your identity."
        />

        {authError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{authError.message}</Text>
            <Button label="Dismiss" variant="ghost" size="sm" onPress={clearAuthError} />
          </View>
        ) : null}

        <View style={styles.actions}>
          <Button label="Sign in" fullWidth onPress={() => navigation.navigate(routes.signIn)} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing['2xl'],
  },
  heroBand: {
    backgroundColor: colors.brand.primary,
    borderRadius: 16,
    padding: spacing['2xl'],
    gap: spacing.sm,
  },
  heroLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.accentSoft,
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
  },
  heroTitle: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.inverse,
    lineHeight: typography.size['2xl'] * typography.lineHeight.snug,
    maxWidth: '80%',
  },
  actions: {
    marginTop: 'auto',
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
