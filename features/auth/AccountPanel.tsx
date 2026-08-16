import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { VerificationBanner } from '@/components/auth/VerificationBanner';
import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';
import { useIsPilotAdmin, useVerificationStatus } from '@/hooks/use-verification';
import type { TabParamList } from '@/src/navigation';
import { roleHintLabel } from '@/utils/profile';

type AccountPanelNavigationProp = BottomTabNavigationProp<TabParamList, 'Profile'>;

export function AccountPanel() {
  const navigation = useNavigation<AccountPanelNavigationProp>();
  const { profile, session, logout } = useAuth();
  const { data: verification } = useVerificationStatus();
  const { data: isAdmin } = useIsPilotAdmin();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const contactVerified = Boolean(session);
  const identityStatus = verification?.status ?? profile?.verification_status ?? 'unverified';
  const isGovVerified = verification?.isGovernmentIdVerified ?? false;

  const handleLogout = async () => {
    setLogoutError(null);
    setLoggingOut(true);
    const result = await logout();
    setLoggingOut(false);

    if (!result.ok) {
      setLogoutError(result.error.message);
      return;
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Account</Text>

      <View style={styles.header}>
        {profile?.avatar_url ? (
          <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarFallback}>
            <Text style={styles.avatarInitial}>
              {(profile?.full_name ?? 'R').slice(0, 1).toUpperCase()}
            </Text>
          </View>
        )}
        <View style={styles.headerText}>
          <Text style={styles.name}>{profile?.full_name ?? 'RideLoop member'}</Text>
          <Text style={styles.meta}>
            {profile?.role_hint ? roleHintLabel(profile.role_hint) : 'Pilot member'}
          </Text>
          <VerificationStatusBadge status={identityStatus} />
        </View>
      </View>

      <VerificationBanner
        contactVerified={contactVerified}
        identityStatus={identityStatus}
        isGovernmentIdVerified={isGovVerified}
      />

      <Card title="Contact">
        {profile?.email ? <Text style={styles.row}>Email: {profile.email}</Text> : null}
        {profile?.phone ? <Text style={styles.row}>Phone: {profile.phone}</Text> : null}
      </Card>

      <Button
        label="Identity verification"
        variant="secondary"
        fullWidth
        onPress={() => navigation.navigate(routes.verification)}
      />

      {isAdmin ? (
        <Button
          label="Pilot admin review queue"
          variant="ghost"
          fullWidth
          onPress={() => navigation.navigate(routes.adminReview)}
        />
      ) : null}

      {logoutError ? <Text style={styles.error}>{logoutError}</Text> : null}

      <Button
        label="Log out"
        variant="danger"
        fullWidth
        loading={loggingOut}
        onPress={() => void handleLogout()}
      />
    </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  avatarFallback: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.xl,
    color: colors.brand.primary,
  },
  headerText: {
    flex: 1,
    gap: spacing.xxs,
  },
  name: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.xl,
    color: colors.text.primary,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  row: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
