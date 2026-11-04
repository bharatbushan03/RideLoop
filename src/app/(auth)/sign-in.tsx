import { useRoute, type RouteProp } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import type { AuthStackParamList } from '@/navigation';
import { signInWithInvitation, signInWithPassword } from '@/services/auth';

type SignInMode = 'invite' | 'password';

const COPY: Record<
  SignInMode,
  { eyebrow: string; title: string; subtitle: string; action: string }
> = {
  invite: {
    eyebrow: 'New member',
    title: 'Join with your invite',
    subtitle:
      'Enter the email and invitation code your administrator sent you, then choose a password for next time.',
    action: 'Continue',
  },
  password: {
    eyebrow: 'Welcome back',
    title: 'Sign in to GreenCommute',
    subtitle: 'Use the email and password you created when you joined.',
    action: 'Sign in',
  },
};

export default function SignInScreen() {
  const route = useRoute<RouteProp<AuthStackParamList, 'SignIn'>>();
  const { authError, clearAuthError, refreshProfile } = useAuth();
  const [mode, setMode] = useState<SignInMode>(route.params?.mode ?? 'invite');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (route.params?.mode) {
      setMode(route.params.mode);
    }
  }, [route.params?.mode]);

  const clearError = () => {
    setError(null);
    clearAuthError();
  };

  const switchMode = (next: SignInMode) => {
    setMode(next);
    setError(null);
    clearAuthError();
    setPassword('');
    setConfirmPassword('');
  };

  const handleSignIn = async () => {
    setError(null);
    clearAuthError();
    setLoading(true);

    if (mode === 'invite') {
      if (password !== confirmPassword) {
        setLoading(false);
        setError('Those passwords do not match.');
        return;
      }
      const result = await signInWithInvitation(email, code, password);
      setLoading(false);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      // RootNavigator observes the updated auth/profile state and swaps the
      // auth stack for Main. Do not reset Main from this nested auth stack:
      // AuthNavigator does not own a Main route.
      await refreshProfile();
      return;
    }

    const result = await signInWithPassword(email, password);
    setLoading(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    await refreshProfile();
  };

  const copy = COPY[mode];
  const visibleError = error ?? authError?.message ?? null;

  return (
    <Screen scroll>
      <View style={styles.container}>
        <View style={styles.switcher} accessibilityRole="tablist">
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === 'invite' }}
            onPress={() => switchMode('invite')}
            style={[styles.switchOption, mode === 'invite' && styles.switchOptionSelected]}
          >
            <Text style={[styles.switchLabel, mode === 'invite' && styles.switchLabelSelected]}>
              Invite code
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === 'password' }}
            onPress={() => switchMode('password')}
            style={[styles.switchOption, mode === 'password' && styles.switchOptionSelected]}
          >
            <Text style={[styles.switchLabel, mode === 'password' && styles.switchLabelSelected]}>
              Email & password
            </Text>
          </Pressable>
        </View>

        <View style={styles.header}>
          <Text style={styles.eyebrow}>{copy.eyebrow}</Text>
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.subtitle}>{copy.subtitle}</Text>
        </View>

        {visibleError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{visibleError}</Text>
          </View>
        ) : null}

        <View style={styles.form}>
          <Input
            label="Email address"
            placeholder="you@example.com"
            value={email}
            onChangeText={(text) => {
              clearError();
              setEmail(text);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
          />

          {mode === 'invite' ? (
            <Input
              label="Invitation code"
              placeholder="RL-XXXXXXXX"
              value={code}
              onChangeText={(text) => {
                clearError();
                setCode(text);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
            />
          ) : null}

          <Input
            label={mode === 'invite' ? 'Create a password' : 'Password'}
            placeholder="At least 8 characters"
            value={password}
            onChangeText={(text) => {
              clearError();
              setPassword(text);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={mode === 'invite' ? 'new-password' : 'current-password'}
            textContentType={mode === 'invite' ? 'newPassword' : 'password'}
          />

          {mode === 'invite' ? (
            <Input
              label="Confirm password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChangeText={(text) => {
                clearError();
                setConfirmPassword(text);
              }}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
            />
          ) : null}

          <Button
            label={copy.action}
            fullWidth
            loading={loading}
            onPress={() => void handleSignIn()}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingTop: spacing.md,
  },
  switcher: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.xl,
    backgroundColor: colors.surface.containerLow,
  },
  switchOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  switchOptionSelected: {
    backgroundColor: colors.surface.backgroundElevated,
    shadowColor: '#12352A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  switchLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    textAlign: 'center',
  },
  switchLabelSelected: {
    fontFamily: typography.fontFamily.sansSemiBold,
    color: colors.brand.primary,
  },
  header: {
    gap: spacing.sm,
  },
  eyebrow: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.accent,
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['3xl'],
    color: colors.text.primary,
    lineHeight: typography.size['3xl'] * typography.lineHeight.snug,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
    maxWidth: '94%',
  },
  form: {
    gap: spacing.lg,
  },
  errorBanner: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.state.errorSoft,
    borderWidth: 1,
    borderColor: colors.state.error,
  },
  errorBannerText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
