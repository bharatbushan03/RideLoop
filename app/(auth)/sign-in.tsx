import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { AuthMethodToggle } from '@/components/auth/AuthMethodToggle';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { sendOtp, startOAuthSignIn } from '@/services/auth';
import { useAuth } from '@/lib/auth-provider';
import type { AuthStackParamList } from '@/src/navigation';
import { useAuthStore } from '@/stores/auth-store';

type SignInScreenNavigationProp = NativeStackNavigationProp<AuthStackParamList, 'SignIn'>;

export default function SignInScreen() {
  const navigation = useNavigation<SignInScreenNavigationProp>();
  const { session, isProfileComplete } = useAuth();
  const channel = useAuthStore((state) => state.channel);
  const contact = useAuthStore((state) => state.contact);
  const markOtpSent = useAuthStore((state) => state.markOtpSent);
  const [error, setError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const setChannel = useAuthStore((state) => state.setChannel);
  const setContact = useAuthStore((state) => state.setContact);

  useEffect(() => {
    if (session && !isProfileComplete) {
      navigation.navigate(routes.createProfile);
    }
  }, [session, isProfileComplete, navigation]);

  const handleSendCode = async () => {
    if (!contact.trim()) {
      setError(
        channel === 'email'
          ? 'Please enter your email address.'
          : 'Please enter your phone number.',
      );
      return;
    }

    setError(null);
    setLoading(true);

    const result = await sendOtp(channel, contact);
    setLoading(false);

    if (!result.ok) {
      setError(result.error.message);
      return;
    }

    markOtpSent();
    navigation.navigate(routes.enterOtp, { phoneOrEmail: contact, method: channel });
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);

    const result = await startOAuthSignIn('google');
    if (!result.ok) {
      setGoogleLoading(false);
      setError(result.error.message);
      return;
    }

    setGoogleLoading(false);
    await Linking.openURL(result.url);
  };

  return (
    <Screen scroll>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>Welcome back</Text>
          <Text style={styles.title}>Sign in to RideLoop</Text>
          <Text style={styles.subtitle}>
            Use your {channel === 'email' ? 'email address' : 'phone number'} to get a secure
            sign-in code.
          </Text>
        </View>

        <AuthMethodToggle
          value={channel}
          onChange={(c) => {
            setError(null);
            setChannel(c);
          }}
        />

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.form}>
          <Input
            label={channel === 'email' ? 'Email address' : 'Phone number'}
            placeholder={channel === 'email' ? 'you@example.com' : '+1 555 000 0000'}
            value={contact}
            onChangeText={(text) => {
              setError(null);
              setContact(text);
            }}
            keyboardType={channel === 'email' ? 'email-address' : 'phone-pad'}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={channel === 'email' ? 'email' : 'tel'}
          />

          <Button
            label="Send verification code"
            fullWidth
            loading={loading}
            onPress={handleSendCode}
          />
        </View>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerLabel}>or</Text>
          <View style={styles.dividerLine} />
        </View>

        <Button
          label="Continue with Google"
          variant="secondary"
          fullWidth
          loading={googleLoading}
          onPress={handleGoogleSignIn}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingTop: spacing.md,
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
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.surface.border,
  },
  dividerLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },
});
