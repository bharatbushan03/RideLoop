import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Alert, Image, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { VerificationBanner } from '@/components/auth/VerificationBanner';
import { StarRating } from '@/components/ui/StarRating';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useEnablePush,
  useNotificationPreferences,
  useOpenNotificationSettings,
  usePushPermissionStatus,
  useSetNotificationPreferences,
} from '@/hooks/use-notifications';
import { usePublicRatings, useReportRating } from '@/hooks/use-ratings';
import { useVerificationStatus } from '@/hooks/use-verification';
import { useAdminRole } from '@/hooks/use-admin';
import { useAuth } from '@/lib/auth-provider';
import type { RideFlowTabNavigationProp } from '@/src/navigation';
import { PREFERENCE_LABELS } from '@/types/notifications';
import { permissionStatusLabel } from '@/utils/notifications';
import { roleHintLabel } from '@/utils/profile';
import { firstName } from '@/utils/rides';
import { normalizeReportReason } from '@/utils/ratings';

const APP_VERSION = '1.0.0'; // You can import from package.json if needed

type ProfilePanelNavigationProp = RideFlowTabNavigationProp<'Profile'>;

export function ProfilePanel() {
  const navigation = useNavigation<ProfilePanelNavigationProp>();
  const { profile, session, logout } = useAuth();
  const { data: verification } = useVerificationStatus();
  const { data: role } = useAdminRole();
  const isStaff = role === 'admin' || role === 'moderator';
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const permissionStatus = usePushPermissionStatus();
  const { data: prefs = undefined } = useNotificationPreferences();
  const setPreferences = useSetNotificationPreferences();
  const enablePush = useEnablePush();
  const openSettings = useOpenNotificationSettings();
  const { data: receivedRatings = [] } = usePublicRatings(profile?.id, 5);
  const reportRating = useReportRating();
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);

  const contactVerified = Boolean(session);
  const identityStatus = verification?.status ?? profile?.verification_status ?? 'unverified';
  const isGovVerified = verification?.isGovernmentIdVerified ?? false;
  const ratingLabel =
    profile && profile.rating_count > 0
      ? `${profile.rating_avg.toFixed(1)} average · ${profile.rating_count} rating${profile.rating_count === 1 ? '' : 's'}`
      : 'No ratings yet';

  const handleTogglePreference = (key: keyof typeof PREFERENCE_LABELS, value: boolean) => {
    if (!prefs) {
      return;
    }
    setPreferences.mutate({ [key]: value });
  };

  const handleReport = async (ratingId: string) => {
    setReportError(null);
    const reason = normalizeReportReason(reportReason);
    if (reason.length === 0) {
      setReportError('Please describe why this rating is inappropriate.');
      return;
    }
    try {
      await reportRating.mutateAsync({ ratingId, reason });
      setReportingId(null);
      setReportReason('');
      Alert.alert('Report submitted', 'A pilot admin will review this rating.');
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Could not submit the report.');
    }
  };

  const renderRatingSummary = (rating: (typeof receivedRatings)[number]) => (
    <View key={rating.rating_id} style={styles.ratingRow}>
      <View style={styles.ratingHeader}>
        <Text style={styles.ratingRater}>{firstName(rating.rater_name ?? 'Rider')}</Text>
        <StarRating value={rating.score} size={14} readonly />
        <Text style={styles.ratingTime}>{formatRatingTime(rating.created_at)}</Text>
      </View>
      {rating.comment ? <Text style={styles.ratingComment}>{rating.comment}</Text> : null}
      {reportingId === rating.rating_id ? (
        <View style={styles.reportBox}>
          <TextInput
            value={reportReason}
            onChangeText={setReportReason}
            placeholder="Why is this rating inappropriate?"
            placeholderTextColor={colors.text.tertiary}
            multiline
            numberOfLines={3}
            maxLength={500}
            style={styles.reportInput}
            accessibilityLabel="Report reason"
          />
          {reportError ? <Text style={styles.error}>{reportError}</Text> : null}
          <View style={styles.reportActions}>
            <Button
              label="Cancel"
              variant="ghost"
              size="sm"
              onPress={() => {
                setReportingId(null);
                setReportReason('');
                setReportError(null);
              }}
            />
            <Button
              label="Submit report"
              variant="danger"
              size="sm"
              loading={reportRating.isPending}
              onPress={() => void handleReport(rating.rating_id)}
            />
          </View>
        </View>
      ) : (
        <Button
          label="Report"
          variant="ghost"
          size="sm"
          onPress={() => {
            setReportingId(rating.rating_id);
            setReportReason('');
            setReportError(null);
          }}
          style={styles.reportAction}
        />
      )}
    </View>
  );

  const formatRatingTime = (iso: string): string => {
    const elapsedMs = Date.now() - new Date(iso).getTime();
    const days = Math.floor(elapsedMs / 86_400_000);
    if (days < 1) {
      return 'today';
    }
    if (days === 1) {
      return 'yesterday';
    }
    return `${days} d ago`;
  };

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
        {isStaff ? (
          <Button
            label="Admin dashboard"
            variant="ghost"
            fullWidth
            onPress={() => navigation.navigate(routes.adminDashboard)}
            style={styles.cardAction}
          />
        ) : null}
        <Button
          label="Driver verification"
          variant="ghost"
          fullWidth
          onPress={() => navigation.navigate(routes.driverVerification)}
          style={styles.cardAction}
        />
      </Card>

      <Card title="Ratings">
        <Text style={styles.row}>{ratingLabel}</Text>
        {receivedRatings.length > 0 ? (
          <View style={styles.ratingList}>
            {receivedRatings.map((rating) => renderRatingSummary(rating))}
          </View>
        ) : null}
        <Text style={styles.hint}>
          Ratings come from completed pilot rides. You can report an inappropriate review — a pilot
          admin will review it.
        </Text>
      </Card>

      <Card title="Notifications">
        <View style={styles.pushRow}>
          <View style={styles.pushRowText}>
            <Text style={styles.rowLabel}>Push notifications</Text>
            <Text style={styles.hint}>
              Status: {permissionStatusLabel(permissionStatus)}. In-app updates always appear on My
              Rides.
            </Text>
          </View>
          {permissionStatus === 'granted' ? (
            <Text style={styles.pushEnabled} accessibilityRole="text">
              Enabled
            </Text>
          ) : permissionStatus === 'denied' ? (
            <Button
              label="Open settings"
              variant="secondary"
              onPress={() => void openSettings()}
              style={styles.pushAction}
            />
          ) : (
            <Button
              label="Enable"
              variant="secondary"
              onPress={() => enablePush.mutate()}
              loading={enablePush.isPending}
              style={styles.pushAction}
            />
          )}
        </View>
        {permissionStatus === 'denied' ? (
          <Text style={styles.hint}>
            Push is disabled for RIDELOOP in your device settings. You can still see updates in the
            app.
          </Text>
        ) : null}
        {prefs ? (
          <View style={styles.toggleList}>
            {(Object.keys(PREFERENCE_LABELS) as (keyof typeof PREFERENCE_LABELS)[]).map((key) => (
              <View key={key} style={styles.toggleRow}>
                <Text style={styles.rowLabel}>{PREFERENCE_LABELS[key]}</Text>
                <Switch
                  value={prefs[key]}
                  onValueChange={(value) => handleTogglePreference(key, value)}
                  trackColor={{ true: colors.brand.primary, false: colors.surface.border }}
                  thumbColor={colors.surface.background}
                  accessibilityLabel={PREFERENCE_LABELS[key]}
                />
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      <Card title="Safety">
        <Text style={styles.hint}>
          Emergency contacts, SOS, trip sharing, safety information, and the tools to report or
          block another user.
        </Text>
        <Button
          label="Open Safety Center"
          variant="secondary"
          fullWidth
          onPress={() => navigation.navigate(routes.safetyCenter, {})}
          style={styles.cardAction}
        />
      </Card>

      <Card title="Settings">
        <Text style={styles.row}>App version: {APP_VERSION}</Text>
        <Text style={styles.row}>Build: closed pilot</Text>
        <Text style={styles.hint}>Corridor preferences will live here later.</Text>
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
    maxWidth: '80%',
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
  pushRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  pushRowText: {
    flex: 1,
  },
  pushAction: {
    alignSelf: 'flex-start',
  },
  pushEnabled: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.success,
  },
  toggleList: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  rowLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
  ratingList: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
  },
  ratingRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
    gap: spacing.xs,
  },
  ratingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  ratingRater: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  ratingTime: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginLeft: 'auto',
  },
  ratingComment: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
  reportAction: {
    alignSelf: 'flex-start',
  },
  reportBox: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  reportInput: {
    minHeight: 72,
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface.backgroundElevated,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  reportActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
});
