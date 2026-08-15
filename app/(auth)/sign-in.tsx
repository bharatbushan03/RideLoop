import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AuthMethodToggle } from '@/components/auth/AuthMethodToggle';
import { LocalDevAuthHint } from '@/components/auth/LocalDevAuthHint';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { sendOtp } from '@/services/auth';
import type { AuthStackParamList } from '@/src/navigation';
import { useAuthStore } from '@/stores/auth-store';

type SignInScreenNavigationProp = NativeStackNavigationProp<AuthStackParamList, 'SignIn'>;

export default function SignInScreen() {
  const navigation = useNavigation<SignInScreenNavigationProp>();
  const channel = useAuthStore((state) => state.channel);
  const contact = useAuthStore((state) => state.contact);
  const setChannel = useAuthStore((state) => state.setChannel);
  const setContact = useAuthStore((state) => state.setContact);
  const markOtpSent = useAuthStore((state) => state.markOtpSent);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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

        <Button
          label="Send code"
          fullWidth
          loading={loading}
          onPress={() => void handleSendCode()}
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
});
