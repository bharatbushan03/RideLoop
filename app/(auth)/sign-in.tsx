import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { AuthMethodToggle } from '@/components/auth/AuthMethodToggle';
import { LocalDevAuthHint } from '@/components/auth/LocalDevAuthHint';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { sendOtp, startOAuthSignIn } from '@/services/auth';
import { usePilotConfigFlags } from '@/hooks/use-pilot';
import { useAuth } from '@/lib/auth-provider';
import type { AuthStackParamList } from '@/src/navigation';
import { useAuthStore } from '@/stores/auth-store';

type SignInScreenNavigationProp = NativeStackNavigationProp<AuthStackParamList, 'SignIn'>;

export default function SignInScreen() {
  const navigation = useNavigation<SignInScreenNavigationProp>();
  const { session } = useAuth();
  const channel = useAuthStore((state) => state.channel);
  const contact = useAuthStore((state) => state.contact);
  const invitationCode = useAuthStore((state) => state.invitationCode);
  const setChannel = useAuthStore((state) => state.setChannel);
  const setContact = useAuthStore((state) => state.setContact);
  const setInvitationCode = useAuthStore((state) => state.setInvitationCode);
  const markOtpSent = useAuthStore((state) => state.markOtpSent);

  const { data: flags } = usePilotConfigFlags();
  const publicSignupEnabled = flags?.find((f) => f.key === 'ENABLE_PUBLIC_SIGNUP')?.value ?? false;

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    if (session) {
      navigation.navigate(routes.createProfile);
    }
  }, [session, navigation]);

  const handleSendCode = async () => {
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

    await Linking.openURL(result.url);
  };

  return (
    <Screen scroll>
      <View style={styles.container}>
        <Text style={styles.title}>Sign in to RideLoop</Text>
        <Text style={styles.subtitle}>
          We&apos;ll send a one-time code. This confirms you control the contact — it is not
          identity verification.
        </Text>

        <AuthMethodToggle value={channel} onChange={setChannel} />

        <LocalDevAuthHint />

        <Input
          label={channel === 'email' ? 'Email address' : 'Phone number'}
          placeholder={channel === 'email' ? 'you@example.com' : '+1 555 000 0000'}
          value={contact}
          onChangeText={setContact}
          keyboardType={channel === 'email' ? 'email-address' : 'phone-pad'}
          autoCapitalize="none"
          autoComplete={channel === 'email' ? 'email' : 'tel'}
          errorText={error ?? undefined}
        />

        <Input
          label="Invitation code"
          placeholder="RL-XXXXXXXX"
          value={invitationCode}
          onChangeText={setInvitationCode}
          autoCapitalize="characters"
          autoCorrect={false}
          helperText={
            publicSignupEnabled
              ? 'Public signup is open — a code is optional.'
              : 'Enter the code from your pilot invitation. You can add it later if you skip it.'
          }
        />

        <Button
          label="Send code"
          fullWidth
          loading={loading}
          onPress={() => void handleSendCode()}
        />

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
          onPress={() => void handleGoogleSignIn()}
        />
      </View>
    </Screen>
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
