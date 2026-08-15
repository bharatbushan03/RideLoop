import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { VerificationBanner } from '@/components/auth/VerificationBanner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useIsPilotAdmin, useVerificationStatus } from '@/hooks/use-verification';
import { useAuth } from '@/lib/auth-provider';
import type { TabParamList } from '@/src/navigation';
import { roleHintLabel } from '@/utils/profile';

const APP_VERSION = '1.0.0'; // You can import from package.json if needed

type ProfilePanelNavigationProp = NativeStackNavigationProp<TabParamList>;

export function ProfilePanel() {
  const navigation = useNavigation<ProfilePanelNavigationProp>();
  const { profile, session, logout } = useAuth();
  const { data: verification } = useVerificationStatus();
  const { data: isAdmin } = useIsPilotAdmin();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const contactVerified = Boolean(session);
  const identityStatus = verification?.status ?? profile?.verification_status ?? 'unverified';
  const isGovVerified = verification?.isGovernmentIdVerified ?? false;
  const ratingLabel =
    profile && profile.rating_count > 0
      ? `${profile.rating_avg.toFixed(1)} average · ${profile.rating_count} rating${profile.rating_count === 1 ? '' : 's'}`
      : 'No ratings yet';

  const handleLogout = async () => {
    setLogoutError(null);
    setLoggingOut(true);
    const result = await logout();
    setLoggingOut(false);

    if (!result.ok) {
      setLogoutError(result.error.message);
      return;
    }

    navigation.reset({
      index: 0,
      routes: [{ name: 'Auth' as any }],
    });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Profile
      </Text>

      <View style={styles.header}>
        {profile?.avatar_url ? (
          <Image
            source={{ uri: profile.avatar_url }}
            style={styles.avatar}
            accessibilityLabel="Profile photo"
          />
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

      <Card title="Personal information">
        {profile?.email ? <Text style={styles.row}>Email: {profile.email}</Text> : null}
        {profile?.phone ? <Text style={styles.row}>Phone: {profile.phone}</Text> : null}
        {profile?.pilot_cohort ? (
          <Text style={styles.row}>Pilot cohort: {profile.pilot_cohort}</Text>
        ) : null}
      </Card>

      <Card title="Verification">
        <VerificationBanner
          contactVerified={contactVerified}
          identityStatus={identityStatus}
          isGovernmentIdVerified={isGovVerified}
        />
        <Button
          label="Manage identity verification"
          variant="secondary"
          fullWidth
          onPress={() => navigation.navigate(routes.verification)}
          style={styles.cardAction}
        />
        {isAdmin ? (
          <Button
            label="Pilot admin review queue"
            variant="ghost"
            fullWidth
            onPress={() => navigation.navigate(routes.adminReview)}
          />
        ) : null}
      </Card>

      <Card title="Rating">
        <Text style={styles.row}>{ratingLabel}</Text>
        <Text style={styles.hint}>Ratings come from completed pilot rides.</Text>
      </Card>

      <Card title="Settings">
        <Text style={styles.row}>App version: {APP_VERSION}</Text>
        <Text style={styles.row}>Build: closed pilot</Text>
        <Text style={styles.hint}>Notification and corridor preferences will live here later.</Text>
      </Card>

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
  hint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.sm,
  },
  cardAction: {
    marginTop: spacing.md,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
