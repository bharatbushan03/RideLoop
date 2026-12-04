import { useNavigation } from '@react-navigation/native';
import { useState, type ReactNode } from 'react';
import { Alert, Image, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import IconBuilding from '@tabler/icons-react-native/IconBuilding';
import IconCar from '@tabler/icons-react-native/IconCar';
import IconId from '@tabler/icons-react-native/IconId';
import IconMail from '@tabler/icons-react-native/IconMail';
import IconPhone from '@tabler/icons-react-native/IconPhone';
import IconStar from '@tabler/icons-react-native/IconStar';
import IconUser from '@tabler/icons-react-native/IconUser';

import { Figure } from '@/components/ui/Figure';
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
import { NativeLanguageField } from '@/features/profile/NativeLanguageField';
import { VehicleManager } from '@/features/profile/VehicleManager';
import { useVehicles } from '@/hooks/use-vehicles';
import { normalizePlate, vehicleStatusLabel, type VehicleVerificationStatus } from '@/services/vehicles/db';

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
  badgeColor,
  last = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  badge?: string;
  badgeColor?: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.infoRow, last && styles.infoRowLast]}>
      <View style={styles.infoIcon}>{icon}</View>
      <View style={styles.infoBody}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue} numberOfLines={2}>
          {value}
        </Text>
      </View>
      {badge ? (
        <Text style={[styles.infoBadge, badgeColor ? { color: badgeColor } : null]}>{badge}</Text>
      ) : null}
    </View>
  );
}

function vehicleBadgeColor(status: VehicleVerificationStatus | null): string {
  switch (status) {
    case 'rejected':
    case 'expired':
      return colors.state.error;
    case 'pending':
      return colors.state.warning;
    case 'verified':
      return colors.state.success;
    default:
      return colors.text.secondary;
  }
}

export function ProfilePanel() {
  const navigation = useNavigation<ProfilePanelNavigationProp>();
  const { profile, organization, logout } = useAuth();
  const { data: vehicles = [] } = useVehicles();
  const registeredVehicle = profile?.vehicle_plate
    ? vehicles.find(
        (vehicle) =>
          normalizePlate(vehicle.plate_number) === normalizePlate(profile.vehicle_plate),
      )
    : undefined;
  const registeredStatus = registeredVehicle?.verification_status ?? null;
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const permissionStatus = usePushPermissionStatus();
  const { data: prefs = undefined } = useNotificationPreferences();
  const setPreferences = useSetNotificationPreferences();
  const enablePush = useEnablePush();
  const openSettings = useOpenNotificationSettings();
  const { data: receivedRatings = [] } = usePublicRatings(profile?.id, 5);
  const hasRatings = (profile?.rating_count ?? 0) > 0;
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
            <View style={styles.ratingLine}>
              {hasRatings ? (
                <>
                  <IconStar color={colors.state.warning} size={18} strokeWidth={2} />
                  <Text style={styles.ratingHeroValue}>
                    {profile?.rating_avg?.toFixed(1) ?? '0.0'}
                  </Text>
                  <Text style={styles.ratingHeroCaption}>
                    (<Figure>{profile?.rating_count ?? 0}</Figure> ratings)
                  </Text>
                </>
              ) : (
                <Text style={styles.meta}>No ratings yet</Text>
              )}
            </View>
            <Text style={styles.meta} numberOfLines={1}>
              {organization?.name ?? 'GreenCommute member'}
            </Text>
          </View>
        </View>
      </Card>

      <SectionHeading title="Personal Information" />
      <Card style={styles.moduleCard}>
        <InfoRow
          icon={<IconUser color={colors.text.secondary} size={18} strokeWidth={2} />}
          label="Full Name"
          value={profile?.full_name ?? 'Not added'}
        />
        <InfoRow
          icon={<IconPhone color={colors.text.secondary} size={18} strokeWidth={2} />}
          label="Mobile Phone"
          value={profile?.phone ?? 'Not added'}
        />
        <InfoRow
          icon={<IconMail color={colors.text.secondary} size={18} strokeWidth={2} />}
          label="Primary Email"
          value={profile?.email ?? 'Not added'}
        />
        <InfoRow
          icon={<IconBuilding color={colors.text.secondary} size={18} strokeWidth={2} />}
          label="Organization"
          value={organization?.name ?? 'Not assigned'}
          last
        />
        <NativeLanguageField />
      </Card>

      <SectionHeading title="Vehicle" badge="Saved" />
      <VehicleManager />

      

      {profile?.role_hint !== 'rider' ? (
        <>
          <SectionHeading title="Driver Information" badge="Active driver" />
          <Card style={styles.moduleCard}>
            <InfoRow
              icon={<IconCar color={colors.text.secondary} size={18} strokeWidth={2} />}
              label="Registered Vehicle"
              value={
                [profile?.vehicle_make, profile?.vehicle_model].filter(Boolean).join(' ') ||
                'Vehicle not added'
              }
              badge={registeredStatus ? vehicleStatusLabel(registeredStatus) : 'Not reviewed'}
              badgeColor={vehicleBadgeColor(registeredStatus)}
            />
            <InfoRow
              icon={<IconId color={colors.text.secondary} size={18} strokeWidth={2} />}
              label="Vehicle Plate"
              value={profile?.vehicle_plate ?? 'Not added'}
              badge="Private"
              last
            />
            <Button
              label="Add driving documents"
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
        {hasRatings ? (
          <View style={styles.ratingSummary}>
            <Text style={styles.ratingValue}>{profile?.rating_avg?.toFixed(1) ?? '0.0'}</Text>
            <View>
              <StarRating value={profile?.rating_avg ?? 0} size={16} readonly />
              <Text style={styles.meta}>out of 5.0</Text>
            </View>
          </View>
        ) : null}
        {receivedRatings.length > 0 ? (
          <View style={styles.ratingList}>
            {receivedRatings.map((rating) => renderRatingSummary(rating))}
          </View>
        ) : (
          <Text style={styles.hint}>
            {hasRatings
              ? 'No recent ratings to show.'
              : 'No ratings yet. Ratings from completed rides will appear here.'}
          </Text>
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
          label="Open Safety Center"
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
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.xl,
    fontWeight: '700',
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  ratingHeroValue: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    fontWeight: '700',
    color: colors.text.primary,
  },
  ratingHeroCaption: {
    ...typography.caption,
    color: colors.text.secondary,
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
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.lg,
    fontWeight: '700',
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
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBody: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  infoLabel: {
    ...typography.caption,
    color: colors.text.tertiary,
  },
  infoValue: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.lg,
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
    fontSize: 44,
    lineHeight: 52,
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
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.xl,
    fontWeight: '700',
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
