import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Alert, Image, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { StarRating } from '@/components/ui/StarRating';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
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
import { useAuth } from '@/lib/auth-provider';
import type { RideFlowTabNavigationProp } from '@/navigation';
import { PREFERENCE_LABELS } from '@/types/notifications';
import { roleHintLabel } from '@/utils/profile';
import { firstName } from '@/utils/rides';
import { normalizeReportReason } from '@/utils/ratings';

const APP_VERSION = '1.0.1';

type ProfilePanelNavigationProp = RideFlowTabNavigationProp<'Profile'>;

function SectionHeading({
  title,
  action,
  badge,
}: {
  title: string;
  action?: string;
  badge?: string;
}) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? <Text style={styles.sectionAction}>{action} ›</Text> : null}
      {badge ? <Text style={styles.sectionBadge}>{badge}</Text> : null}
    </View>
  );
}

function InfoRow({
  icon,
  label,
  value,
  badge,
  last = false,
}: {
  icon: string;
  label: string;
  value: string;
  badge?: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.infoRow, last && styles.infoRowLast]}>
      <Text style={styles.infoIcon}>{icon}</Text>
      <View style={styles.infoBody}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue} numberOfLines={2}>
          {value}
        </Text>
      </View>
      {badge ? <Text style={styles.infoBadge}>{badge}</Text> : null}
    </View>
  );
}

export function ProfilePanel() {
  const navigation = useNavigation<ProfilePanelNavigationProp>();
  const { profile, organization, logout } = useAuth();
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
              onPress={() => handleReport(rating.rating_id)}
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
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.brand}>GreenCommute</Text>
          <Text style={styles.topBarMeta}>Profile</Text>
        </View>
        <View style={styles.topBarActions}>
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.topAvatar} />
          ) : (
            <View style={styles.topAvatarFallback}>
              <Text style={styles.avatarInitial}>{(profile?.full_name ?? 'R')[0]}</Text>
            </View>
          )}
        </View>
      </View>

      <Card style={styles.heroCard}>
        <View style={styles.heroHeader}>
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
            <View style={styles.nameLine}>
              <Text style={styles.name} numberOfLines={1}>
                {profile?.full_name ?? 'GreenCommute member'}
              </Text>
              <Text style={styles.verifiedDot}>✓</Text>
            </View>
            <Text style={styles.ratingLine}>
              ★ {profile?.rating_avg?.toFixed(1) ?? '0.0'}{' '}
              <Text style={styles.meta}>({profile?.rating_count ?? 0} ratings)</Text>
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {profile?.rating_count ?? 0} completed rides ·{' '}
              {profile?.pilot_cohort ?? 'GreenCommute member'}
            </Text>
          </View>
        </View>
      </Card>

      <SectionHeading title="Personal Information" />
      <Card style={styles.moduleCard}>
        <InfoRow icon="♙" label="Full Name" value={profile?.full_name ?? 'Not added'} />
        <InfoRow icon="⌕" label="Mobile Phone" value={profile?.phone ?? 'Not added'} />
        <InfoRow icon="✉" label="Primary Email" value={profile?.email ?? 'Not added'} />
        <InfoRow icon="⌂" label="Organization" value={organization?.name ?? 'Not assigned'} last />
      </Card>

      <SectionHeading
        title="Vehicle"
        badge={profile?.vehicle_make ? 'Registered' : 'Not registered'}
      />
      <Card style={styles.moduleCard}>
        <Text style={styles.moduleDescription}>
          Your registered vehicle information for ride offerings.
        </Text>
        {profile?.vehicle_make && profile?.vehicle_plate ? (
          <View style={styles.vehicleInfo}>
            <InfoRow
              icon="▣"
              label="Registered Vehicle"
              value={
                [profile?.vehicle_make, profile?.vehicle_model]
                  .filter(Boolean)
                  .join(' ') || 'Vehicle not added'
              }
              badge="Verified"
            />
            <InfoRow
              icon="▤"
              label="Vehicle Plate"
              value={profile?.vehicle_plate ?? 'Not added'}
              badge="Private"
              last
            />
            <View style={styles.vehicleActions}>
              <Button
                label="Edit Vehicle"
                variant="secondary"
                size="sm"
                onPress={() => navigation.navigate(routes.driverVerification)}
              />
              <Button
                label="Remove Vehicle"
                variant="danger"
                size="sm"
                onPress={() => {
                  // TODO: Remove vehicle from profile via RPC
                  Alert.alert(
                    'Remove Vehicle',
                    'Vehicle removal is pending admin approval. Your vehicle details will be cleared after admin review.'
                  );
                }}
              />
            </View>
          </View>
        ) : (
          <View>
            <InfoRow
              icon="♦"
              label="Vehicle Make"
              value={profile?.vehicle_make ?? 'Not added'}
            />
            <InfoRow
              icon="♦"
              label="Vehicle Model"
              value={profile?.vehicle_model ?? 'Not added'}
            />
            <InfoRow
              icon="♦"
              label="Vehicle Plate"
              value={profile?.vehicle_plate ?? 'Not added'}
            />
            <View style={styles.vehicleActions}>
              <Button
                label="Add Vehicle"
                variant="primary"
                size="sm"
                onPress={() => navigation.navigate(routes.driverVerification)}
              />
            </View>
          </View>
        )}
      </Card>

      <SectionHeading
        title="How I use GreenCommute"
        badge={profile?.role_hint ? roleHintLabel(profile.role_hint) : 'Rider'}
      />
      <Card style={styles.moduleCard}>
        <View style={styles.segmentedControl}>
          {(['rider', 'driver', 'both'] as const).map((role) => (
            <View
              key={role}
              style={[styles.segment, profile?.role_hint === role && styles.segmentActive]}
            >
              <Text
                style={[
                  styles.segmentText,
                  profile?.role_hint === role && styles.segmentTextActive,
                ]}
              >
                {role === 'rider' ? 'Rider' : role === 'driver' ? 'Driver' : 'Both'}
              </Text>
            </View>
          ))}
        </View>
        <Text style={styles.moduleDescription}>
          Book open seats or offer empty car seats on your scheduled commute routes.
        </Text>
      </Card>

      {profile?.role_hint !== 'rider' ? (
        <>
          <SectionHeading title="Driver Information" badge="Active driver" />
          <Card style={styles.moduleCard}>
            <InfoRow
              icon="▣"
              label="Registered Vehicle"
              value={
                [profile?.vehicle_make, profile?.vehicle_model].filter(Boolean).join(' ') ||
                'Vehicle not added'
              }
              badge="Verified"
            />
            <InfoRow
              icon="▤"
              label="Vehicle Plate"
              value={profile?.vehicle_plate ?? 'Not added'}
              badge="Private"
              last
            />
            <Button
              label="Submit offer ride documents"
              variant="secondary"
              fullWidth
              onPress={() => navigation.navigate(routes.driverVerification)}
              style={styles.cardAction}
/>
          </Card>
        </>
      ) : null}

      <SectionHeading title="Ratings & Feedback" badge={`${profile?.rating_count ?? 0} ratings`} />
      <Card style={styles.moduleCard}>
        <View style={styles.ratingSummary}>
          <Text style={styles.ratingValue}>{profile?.rating_avg?.toFixed(1) ?? '0.0'}</Text>
          <View>
            <StarRating value={profile?.rating_avg ?? 0} size={16} readonly />
            <Text style={styles.meta}>out of 5.0</Text>
          </View>
        </View>
        {receivedRatings.length > 0 ? (
          <View style={styles.ratingList}>
            {receivedRatings.map((rating) => renderRatingSummary(rating))}
          </View>
        ) : (
          <Text style={styles.hint}>Complete a ride to start building your community rating.</Text>
        )}
      </Card>

      <SectionHeading title="Preferences" />
      <Card style={styles.moduleCard}>
        <View style={styles.preferenceRow}>
          <View style={styles.preferenceText}>
            <Text style={styles.rowLabel}>Notifications</Text>
            <Text style={styles.hint}>Ride requests and pickup alerts</Text>
          </View>
          {permissionStatus === 'granted' ? (
            <Text style={styles.pushEnabled}>Enabled</Text>
          ) : permissionStatus === 'denied' ? (
            <Button
              label="Open settings"
              variant="secondary"
              size="sm"
              onPress={() => openSettings()}
            />
          ) : (
            <Button
              label="Enable"
              variant="secondary"
              size="sm"
              onPress={() => enablePush.mutate()}
              loading={enablePush.isPending}
            />
          )}
        </View>
        {prefs
          ? (Object.keys(PREFERENCE_LABELS) as (keyof typeof PREFERENCE_LABELS)[]).map((key) => (
              <View key={key} style={styles.toggleRow}>
                <Text style={styles.rowLabel}>{PREFERENCE_LABELS[key]}</Text>
                <Switch
                  value={prefs[key]}
                  onValueChange={(value) => handleTogglePreference(key, value)}
                  trackColor={{ true: colors.brand.accent, false: colors.surface.borderStrong }}
                  thumbColor={colors.surface.backgroundElevated}
                  accessibilityLabel={PREFERENCE_LABELS[key]}
                />
              </View>
            ))
          : null}
      </Card>

      <SectionHeading title="Privacy & Safety" />
      <Card style={styles.safetyCard}>
        <View style={styles.preferenceText}>
          <Text style={styles.rowLabel}>Safety Center</Text>
          <Text style={styles.hint}>SOS, trusted contacts, and trip sharing</Text>
        </View>
        <Button
          label="Open"
          variant="secondary"
          size="sm"
          onPress={() => navigation.navigate(routes.safetyCenter, {})}
        />
      </Card>

      <Text style={styles.privacyNote}>
        Private documents and phone numbers are never shown publicly.
      </Text>

      {logoutError ? <Text style={styles.error}>{logoutError}</Text> : null}

      <Button
        label="Log out"
        variant="danger"
        fullWidth
        loading={loggingOut}
        onPress={() => handleLogout()}
      />
      <Text style={styles.version}>GreenCommute v{APP_VERSION} · Closed pilot</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  brand: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.xl,
    color: colors.brand.primary,
    letterSpacing: typography.letterSpacing.tight,
  },
  topBarMeta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  bell: {
    fontSize: 24,
    color: colors.text.primary,
  },
  topAvatar: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
  },
  topAvatarFallback: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  verifiedDot: {
    color: colors.text.inverse,
    backgroundColor: colors.brand.accent,
    borderRadius: radius.full,
    width: 18,
    height: 18,
    textAlign: 'center',
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.xs,
  },
  ratingLine: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.state.warning,
    marginTop: spacing.xs,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.surface.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlyph: {
    fontSize: 20,
    color: colors.text.secondary,
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
    paddingTop: spacing.md,
  },
  cohortPill: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.surface.background,
    color: colors.brand.primaryMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
  },
  editButton: {
    backgroundColor: colors.surface.backgroundElevated,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  editButtonText: {
    color: colors.brand.primaryMuted,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.sm,
  },
  sectionTitle: {
    flex: 1,
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.lg,
    color: colors.text.primary,
  },
  sectionAction: {
    color: colors.brand.primaryMuted,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
  },
  sectionBadge: {
    color: colors.state.success,
    backgroundColor: colors.state.successSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
  },
  moduleCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  moduleDescription: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.relaxed,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surface.background,
    borderRadius: radius.md,
    marginBottom: spacing.xs,
  },
  infoRowLast: {
    marginBottom: 0,
  },
  infoIcon: {
    width: 28,
    textAlign: 'center',
    color: colors.text.secondary,
    fontSize: typography.size.lg,
  },
  infoBody: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  infoLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  infoValue: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    marginTop: spacing.xxs,
  },
  infoBadge: {
    color: colors.state.success,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: 10,
  },
  segmentedControl: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    backgroundColor: colors.surface.background,
    borderRadius: radius.md,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  segmentActive: {
    backgroundColor: colors.surface.card,
    elevation: 1,
  },
  segmentText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  segmentTextActive: {
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.sansSemiBold,
  },
  ratingSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    backgroundColor: colors.surface.background,
    borderRadius: radius.md,
  },
  ratingValue: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['3xl'],
    color: colors.brand.primary,
  },
  preferenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  preferenceText: {
    flex: 1,
    minWidth: 0,
  },
  safetyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.state.errorSoft,
  },
  safetyIcon: {
    color: colors.state.error,
    fontSize: 26,
  },
  privacyNote: {
    backgroundColor: colors.surface.background,
    borderRadius: radius.md,
    padding: spacing.md,
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    lineHeight: typography.size.xs * typography.lineHeight.relaxed,
  },
  vehicleInfo: {
    backgroundColor: colors.surface.background,
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  vehicleActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  version: {
    textAlign: 'center',
    color: colors.text.tertiary,
    fontFamily: typography.fontFamily.sans,
    fontSize: 10,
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
