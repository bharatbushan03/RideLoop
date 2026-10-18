import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';

import { RoleHintSelector } from '@/components/auth/RoleHintSelector';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { PILOT_QUERY_KEYS, useRedeemInvitation } from '@/hooks/use-pilot';
import { apiJson } from '@/lib/api';
import { useAuth } from '@/lib/auth-provider';
import { supabase } from '@/lib/supabase';
import { completeProfile } from '@/services/auth';
import type { AuthStackParamList } from '@/navigation';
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
  const queryClient = useQueryClient();
  const channel = useAuthStore((state) => state.channel);
  const contact = useAuthStore((state) => state.contact);
  const resetAuthFlow = useAuthStore((state) => state.reset);

  const authEmail = useMemo(
    () => session?.user.email ?? (channel === 'email' ? contact.trim() : ''),
    [session?.user.email, channel, contact],
  );
  const authPhone = useMemo(
    () => session?.user.phone ?? (channel === 'phone' ? normalizePhoneInput(contact) : ''),
    [session?.user.phone, channel, contact],
  );
  const oauthName = useMemo(() => {
    const meta = session?.user.user_metadata;
    return (meta?.full_name || meta?.name || '') as string;
  }, [session?.user.user_metadata]);

  const [fullName, setFullName] = useState(oauthName);
  const [phone, setPhone] = useState(authPhone);
  const [email, setEmail] = useState(authEmail);
  const [roleHint, setRoleHint] = useState<RoleHint>('rider');
  const [avatarUri, setAvatarUri] = useState<string | null>(
    (session?.user.user_metadata?.avatar_url as string) ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [organizations, setOrganizations] = useState<{ id: string; name: string }[]>([]);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [invitationCode, setInvitationCode] = useState('');
  const redeemInvitation = useRedeemInvitation();

  useEffect(() => {
    let cancelled = false;
    apiJson<{ rows: { id: string; name: string }[] }>('/api/mobile/organizations')
      .then(({ rows }) => {
        if (cancelled) return;
        setOrganizations(rows);
        if (rows.length === 1 && rows[0]) setOrganizationId(rows[0].id);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          console.warn('Organization loading failed:', loadError);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Synchronize defaults if session finishes loading after mount
  useEffect(() => {
    if (oauthName && !fullName) {
      setFullName(oauthName);
    }
    if (authEmail && !email) {
      setEmail(authEmail);
    }
    if (authPhone && !phone) {
      setPhone(authPhone);
    }
  }, [oauthName, authEmail, authPhone]);

  const pickPhoto = async () => {
    try {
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
    } catch (err) {
      console.warn('Image picker error:', err);
    }
  };

  const handleSubmit = async () => {
    let activeUserId = session?.user.id;

    // Fallback: fetch session directly if React state is lagging
    if (!activeUserId) {
      const { data } = await supabase.auth.getSession();
      activeUserId = data.session?.user.id;
    }

    if (!activeUserId) {
      setError('You are not signed in. Please sign in again.');
      return;
    }

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }
    if (organizations.length > 0 && !organizationId) {
      setError('Choose your organization.');
      return;
    }

    setError(null);
    setLoading(true);

    const finalPhone = phone.trim() || authPhone || undefined;
    const finalEmail = email.trim() || authEmail || undefined;

    const result = await completeProfile(activeUserId, {
      fullName: trimmedName,
      phone: finalPhone,
      email: finalEmail,
      avatarUri,
      roleHint,
      organizationId,
    });

    if (!result.ok) {
      setLoading(false);
      setError(result.error.message);
      return;
    }

    if (invitationCode.trim()) {
      try {
        await redeemInvitation.mutateAsync(invitationCode.trim());
      } catch (redeemError) {
        setLoading(false);
        setError(
          redeemError instanceof Error ? redeemError.message : 'Could not redeem that invitation.',
        );
        return;
      }
    }

    resetAuthFlow();

    await refreshProfile();

    if (activeUserId) {
      await queryClient.invalidateQueries({ queryKey: PILOT_QUERY_KEYS.access(activeUserId) });
    }

    setLoading(false);

    // Parent RootNavigator handles transition via auth state change automatically
    const parentNav = navigation.getParent();
    if (parentNav) {
      try {
        parentNav.reset({
          index: 0,
          routes: [{ name: 'Main' as any }],
        });
      } catch {
        // RootNavigator state listener will switch automatically
      }
    }
  };

  return (
    <Screen scroll>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Create your profile</Text>
          <Text style={styles.subtitle}>
            Set up your profile to start finding and sharing rides on RIDELOOP.
          </Text>
        </View>

        <Pressable style={styles.avatarPicker} onPress={() => void pickPhoto()} hitSlop={8}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatarPlaceholderContainer}>
              <Text style={styles.avatarIcon}>📷</Text>
              <Text style={styles.avatarPlaceholder}>Add photo</Text>
            </View>
          )}
        </Pressable>

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.form}>
          <Input
            label="Full name"
            placeholder="e.g. Alex Smith"
            value={fullName}
            onChangeText={(text) => {
              setError(null);
              setFullName(text);
            }}
            autoComplete="name"
            autoCapitalize="words"
          />

          <Input
            label="Email address"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            editable={channel !== 'email'}
            helperText={channel === 'email' ? 'Verified from sign-in' : undefined}
          />

          <Input
            label="Phone number (optional)"
            placeholder="+1 555 000 0000"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            editable={channel !== 'phone'}
            helperText={channel === 'phone' ? 'Verified from sign-in' : undefined}
          />

          <RoleHintSelector value={roleHint} onChange={setRoleHint} />

          <Input
            label="Invitation code (optional)"
            placeholder="RL-XXXXXXXX"
            value={invitationCode}
            onChangeText={(text) => {
              setError(null);
              setInvitationCode(text.toUpperCase());
            }}
            autoCapitalize="characters"
            helperText="If your pilot team sent you a code, enter it here."
          />

          {organizations.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={styles.subtitle}>Organization</Text>
              {organizations.map((org) => {
                const selected = org.id === organizationId;
                return (
                  <Pressable
                    key={org.id}
                    onPress={() => {
                      setError(null);
                      setOrganizationId(org.id);
                    }}
                    style={{
                      padding: spacing.md,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: selected ? colors.brand.primary : colors.surface.border,
                      backgroundColor: selected ? colors.brand.primarySoft : colors.surface.card,
                    }}
                  >
                    <Text style={{ color: colors.text.primary }}>{org.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <Button
            label="Get Started"
            fullWidth
            loading={loading}
            onPress={() => void handleSubmit()}
          />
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
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
    maxWidth: '90%',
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
    borderWidth: 1.5,
    borderColor: colors.brand.primary,
    borderStyle: 'dashed',
  },
  avatarImage: {
    width: 96,
    height: 96,
  },
  avatarPlaceholderContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  avatarIcon: {
    fontSize: 22,
  },
  avatarPlaceholder: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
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
  form: {
    gap: spacing.lg,
  },
});
