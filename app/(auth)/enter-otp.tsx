import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { LocalDevAuthHint } from '@/components/auth/LocalDevAuthHint';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { sendOtp, verifyOtp } from '@/services/auth';
import { redeemInvitation } from '@/services/pilot/db';
import type { AuthStackParamList } from '@/src/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { maskContact } from '@/utils/profile';

type EnterOtpScreenNavigationProp = NativeStackNavigationProp<AuthStackParamList, 'EnterOtp'>;

export default function EnterOtpScreen() {
  const navigation = useNavigation<EnterOtpScreenNavigationProp>();
  const { refreshProfile, isAuthenticated, isProfileComplete } = useAuth();
  const channel = useAuthStore((state) => state.channel);
  const contact = useAuthStore((state) => state.contact);
  const invitationCode = useAuthStore((state) => state.invitationCode);
  const markOtpSent = useAuthStore((state) => state.markOtpSent);

  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!contact.trim()) {
      navigation.replace(routes.signIn);
    }
  }, [navigation, contact]);

  useEffect(() => {
    if (isAuthenticated) {
      navigation.replace(routes.createProfile);
    }
  }, [navigation, isAuthenticated]);

  const handleVerify = async () => {
    setError(null);
    setLoading(true);

    const result = await verifyOtp(channel, contact, otp);
    if (!result.ok) {
      setLoading(false);
      setError(result.error.message);
      return;
    }

    await refreshProfile();

    // Redeem the pilot invitation now that we have a session. A provided but
    // invalid code blocks the flow so the user can correct it; omitting the
    // code entirely is allowed (returning approved users) — the pilot access
    // gate later decides what the account may do.
    const code = invitationCode.trim();
    if (code) {
      try {
        await redeemInvitation(code);
      } catch (err) {
        setLoading(false);
        setError(
          err instanceof Error ? err.message : 'This invitation code could not be redeemed.',
        );
        return;
      }
    }

    setLoading(false);
    if (isAuthenticated && isProfileComplete) {
      return;
    }
    navigation.replace(routes.createProfile);
  };

  const handleResend = async () => {
    setError(null);
    setResending(true);

    const result = await sendOtp(channel, contact);
    setResending(false);

    if (!result.ok) {
      setError(result.error.message);
      return;
    }

    markOtpSent();
    setOtp('');
  };

  return (
    <Screen scroll>
      <View style={styles.container}>
        <Text style={styles.title}>Enter your code</Text>
        <Text style={styles.subtitle}>
          Sent to {maskContact(channel === 'email' ? contact : contact)}. Codes expire after a few
          minutes.
        </Text>

        <LocalDevAuthHint />

        <Input
          label="Verification code"
          placeholder="123456"
          value={otp}
          onChangeText={setOtp}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          maxLength={8}
          errorText={error ?? undefined}
        />

        <Button label="Verify" fullWidth loading={loading} onPress={() => void handleVerify()} />

        <Pressable onPress={() => void handleResend()} disabled={resending}>
          <Text style={styles.resend}>{resending ? 'Sending a new code…' : 'Resend code'}</Text>
        </Pressable>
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
  resend: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
    textAlign: 'center',
  },
});
