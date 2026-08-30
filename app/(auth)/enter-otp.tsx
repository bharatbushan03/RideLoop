import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LocalDevAuthHint } from '@/components/auth/LocalDevAuthHint';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { sendOtp, verifyOtp } from '@/services/auth';
import type { AuthStackParamList } from '@/src/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { isProfileComplete as checkProfileComplete, maskContact } from '@/utils/profile';

type EnterOtpScreenNavigationProp = NativeStackNavigationProp<AuthStackParamList, 'EnterOtp'>;

export default function EnterOtpScreen() {
  const navigation = useNavigation<EnterOtpScreenNavigationProp>();
  const { refreshProfile } = useAuth();
  const channel = useAuthStore((state) => state.channel);
  const contact = useAuthStore((state) => state.contact);
  const markOtpSent = useAuthStore((state) => state.markOtpSent);

  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(30);

  useEffect(() => {
    if (!contact.trim()) {
      navigation.replace(routes.signIn);
    }
  }, [navigation, contact]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      setResendCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleVerify = async (codeToVerify = otp) => {
    const code = codeToVerify.trim();
    if (code.length < 4) {
      setError('Please enter the verification code.');
      return;
    }

    setError(null);
    setInfoMessage(null);
    setLoading(true);

    const result = await verifyOtp(channel, contact, code);
    if (!result.ok) {
      setLoading(false);
      setError(result.error.message);
      return;
    }

    // Refresh profile right after verification
    const profile = await refreshProfile();
    setLoading(false);

    if (checkProfileComplete(profile)) {
      // User already has an active complete profile, navigate into main app
      const parentNav = navigation.getParent();
      if (parentNav) {
        try {
          parentNav.reset({
            index: 0,
            routes: [{ name: 'Main' as any }],
          });
        } catch {
          // RootNavigator state listener handles switch
        }
      }
    } else {
      // New user or incomplete profile, go to create profile
      navigation.replace(routes.createProfile);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setError(null);
    setInfoMessage(null);
    setResending(true);

    const result = await sendOtp(channel, contact);
    setResending(false);

    if (!result.ok) {
      setError(result.error.message);
      return;
    }

    markOtpSent();
    setOtp('');
    setResendCooldown(30);
    setInfoMessage('A new verification code has been sent.');
  };

  const handleChangeContact = () => {
    navigation.navigate(routes.signIn);
  };

  return (
    <Screen scroll>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Enter verification code</Text>
          <View style={styles.contactRow}>
            <Text style={styles.subtitle}>Sent to {maskContact(contact)}.</Text>
            <Pressable onPress={handleChangeContact} hitSlop={8}>
              <Text style={styles.editContactText}>Change</Text>
            </Pressable>
          </View>
        </View>

        <LocalDevAuthHint />

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        ) : null}

        {infoMessage ? (
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerText}>{infoMessage}</Text>
          </View>
        ) : null}

        <View style={styles.form}>
          <Input
            label="6-digit code"
            placeholder="123456"
            value={otp}
            onChangeText={(text) => {
              setError(null);
              setOtp(text);
              if (text.length === 6) {
                void handleVerify(text);
              }
            }}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            maxLength={8}
            autoFocus
          />

          <Button
            label="Verify & Continue"
            fullWidth
            loading={loading}
            onPress={() => void handleVerify()}
          />

          <Pressable
            style={styles.resendButton}
            onPress={() => void handleResend()}
            disabled={resending || resendCooldown > 0}
          >
            <Text style={[styles.resendText, resendCooldown > 0 && styles.resendTextDisabled]}>
              {resending
                ? 'Sending a new code…'
                : resendCooldown > 0
                  ? `Resend code in ${resendCooldown}s`
                  : 'Resend code'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
    paddingTop: spacing.sm,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  editContactText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
    textDecorationLine: 'underline',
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
  infoBanner: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.state.successSoft,
    borderWidth: 1,
    borderColor: colors.state.success,
  },
  infoBannerText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.success,
  },
  resendButton: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  resendText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  resendTextDisabled: {
    color: colors.text.tertiary,
  },
});
