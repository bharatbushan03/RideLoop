import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';

import { RoleHintSelector } from '@/components/auth/RoleHintSelector';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/layout/Screen';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { updateProfile } from '@/services/auth';
import type { RootStackParamList } from '@/navigation';
import type { RoleHint } from '@/types/database';

type EditProfileNavigationProp = NativeStackNavigationProp<RootStackParamList, 'EditProfile'>;

export default function EditProfileScreen() {
  const navigation = useNavigation<EditProfileNavigationProp>();
  const { profile, session, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [roleHint, setRoleHint] = useState<RoleHint>('rider');
  const [avatarUri, setAvatarUri] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) {
      return;
    }
    setFullName(profile.full_name ?? '');
    setPhone(profile.phone ?? '');
    setEmail(profile.email ?? '');
    setRoleHint(profile.role_hint ?? 'rider');
  }, [profile]);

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
    const uri = result.assets?.[0]?.uri;
    if (uri) {
      setAvatarUri(uri);
      setError(null);
    }
  };

  const handleSave = async () => {
    const userId = session?.user.id;
    if (!userId) {
      setError('You are not signed in. Please sign in again.');
      return;
    }

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }

    setError(null);
    setSaving(true);
    const result = await updateProfile(userId, {
      fullName: profile?.full_name?.trim() || trimmedName,
      phone: profile?.phone ?? phone,
      email: profile?.email ?? email,
      roleHint,
      avatarUri,
    });

    if (!result.ok) {
      setSaving(false);
      setError(result.error.message);
      return;
    }

    await refreshProfile();
    setSaving(false);
    navigation.goBack();
  };

  return (
    <Screen scroll>
      <View style={styles.container}>
        <Text style={styles.subtitle}>Keep your GreenCommute profile details up to date.</Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change profile photo"
          onPress={() => void pickPhoto()}
          style={styles.avatarPicker}
        >
          {avatarUri || profile?.avatar_url ? (
            <Image
              source={{ uri: avatarUri ?? profile?.avatar_url ?? undefined }}
              style={styles.avatar}
            />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitial}>{(fullName || 'R').charAt(0).toUpperCase()}</Text>
            </View>
          )}
          <Text style={styles.photoAction}>Change photo</Text>
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.form}>
          <Input
            label="Full name"
            value={fullName}
            editable={false}
            helperText="Your administrator entered this name."
          />
          <Input
            label="Mobile phone"
            value={phone}
            editable={false}
            keyboardType="phone-pad"
            helperText="Your administrator entered this mobile number."
          />
          <Input
            label="Primary email"
            value={email}
            editable={false}
            keyboardType="email-address"
            autoCapitalize="none"
            helperText="This is the email that received your invitation code."
          />
          <RoleHintSelector value={roleHint} onChange={setRoleHint} />
        </View>

        <Button label="Save profile" loading={saving} onPress={() => void handleSave()} fullWidth />
        <Button label="Cancel" variant="ghost" onPress={() => navigation.goBack()} fullWidth />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  subtitle: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
  },
  avatarPicker: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: radius.full,
  },
  avatarFallback: {
    width: 96,
    height: 96,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.primarySoft,
  },
  avatarInitial: {
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['3xl'],
  },
  photoAction: {
    color: colors.brand.accent,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
  },
  error: {
    color: colors.state.error,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
  },
  form: {
    gap: spacing.lg,
  },
});
