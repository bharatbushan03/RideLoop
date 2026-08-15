import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';

import { RoleHintSelector } from '@/components/auth/RoleHintSelector';
import { VerificationBanner } from '@/components/auth/VerificationBanner';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { completeProfile } from '@/services/auth';
import type { AuthStackParamList } from '@/src/navigation';
import { useAuthStore } from '@/stores/auth-store';
import type { RoleHint } from '@/types/database';
import { normalizePhoneInput } from '@/utils/phone';

type CreateProfileScreenNavigationProp = NativeStackNavigationProp<
  AuthStackParamList,
  'CreateProfile'
>;

export default function CreateProfileScreen() {
  const navigation = useNavigation<CreateProfileScreenNavigationProp>();
  const { session, refreshProfile } = useAuth();
  const channel = useAuthStore((state) => state.channel);
  const contact = useAuthStore((state) => state.contact);
  const resetAuthFlow = useAuthStore((state) => state.reset);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState(channel === 'phone' ? normalizePhoneInput(contact) : '');
  const [email, setEmail] = useState(channel === 'email' ? contact.trim() : '');
  const [roleHint, setRoleHint] = useState<RoleHint>('rider');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const userId = session?.user.id;

  const authEmail = useMemo(
    () => session?.user.email ?? (channel === 'email' ? contact.trim() : ''),
    [session?.user.email, channel, contact],
  );
  const authPhone = useMemo(
    () => session?.user.phone ?? (channel === 'phone' ? normalizePhoneInput(contact) : ''),
    [session?.user.phone, channel, contact],
  );

  const pickPhoto = async () => {
    const result = await launchImageLibrary({
      mediaType: 'photo',
      includeBase64: false,
      maxHeight: 800,
      maxWidth: 800,
      quality: 0.8,
    });

    if (result.didCancel) {
      return;
    }

    if (result.errorMessage) {
      setError(result.errorMessage);
      return;
    }

    if (result.assets && result.assets[0]?.uri) {
      setAvatarUri(result.assets[0].uri);
      setError(null);
    }
  };

  const handleSubmit = async () => {
    if (!userId) {
      setError('User not authenticated.');
      return;
    }

    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }

    setError(null);
    setLoading(true);

    const result = await completeProfile(userId, {
      fullName: fullName.trim(),
      phone: phone.trim() || authPhone || undefined,
      email: email.trim() || authEmail || undefined,
      avatarUri,
      roleHint,
    });

    setLoading(false);

    if (!result.ok) {
      setError(result.error.message);
      return;
    }

    resetAuthFlow();
    await refreshProfile();
    navigation.reset({
      index: 0,
      routes: [{ name: 'Main' as any }],
    });
  };

  return (
    <Screen scroll>
      <View style={styles.container}>
        <Text style={styles.title}>Create your profile</Text>
        <Text style={styles.subtitle}>
          Tell us how you plan to use RideLoop in this closed pilot.
        </Text>

        <VerificationBanner contactVerified identityStatus="unverified" />

        <Pressable style={styles.avatarPicker} onPress={() => void pickPhoto()}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarPlaceholder}>Add photo (optional)</Text>
          )}
        </Pressable>

        <Input
          label="Full name"
          placeholder="Your name"
          value={fullName}
          onChangeText={setFullName}
          autoComplete="name"
        />

        <Input
          label="Phone"
          placeholder="+1 555 000 0000"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          editable={channel !== 'phone'}
          helperText={channel === 'phone' ? 'Prefilled from sign-in' : undefined}
        />

        <Input
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          editable={channel !== 'email'}
          helperText={channel === 'email' ? 'Prefilled from sign-in' : undefined}
        />

        <RoleHintSelector value={roleHint} onChange={setRoleHint} />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          label="Continue to RideLoop"
          fullWidth
          loading={loading}
          onPress={() => void handleSubmit()}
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
  avatarPicker: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.surface.border,
  },
  avatarImage: {
    width: 96,
    height: 96,
  },
  avatarPlaceholder: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
