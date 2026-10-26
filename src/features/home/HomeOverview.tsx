import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { RideCard } from '@/components/rides/RideCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';

import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useMarkNotificationsRead, useNotifications, useUpcomingRide } from '@/hooks/use-rides';
import { useAuth } from '@/lib/auth-provider';
import { supabase } from '@/lib/supabase';
import { fetchPersonalImpact } from '@/services/impact';
import type { GreenImpactSummary } from '@/types/impact';
import { fetchAchievements } from '@/services/gamification';
import type { AchievementSummary } from '@/types/gamification';
import type { TabParamList } from '@/navigation';
import { formatRelativeDeparture } from '@/utils/rides';

type HomeNavigationProp = BottomTabNavigationProp<TabParamList, 'Home'>;

export function HomeOverview() {
  const navigation = useNavigation<HomeNavigationProp>();
  const { profile, organization } = useAuth();
  const { data: upcoming, isLoading, isError, error, refetch } = useUpcomingRide();
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const [notices, setNotices] = useState<{ id: string; title: string; body: string }[]>([]);
  const [impact, setImpact] = useState<GreenImpactSummary | null>(null);
  const [achievements, setAchievements] = useState<AchievementSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('announcements')
      .select('id, title, body')
      .order('created_at', { ascending: false })
      .limit(3)
      .then(({ data }) => {
        if (!cancelled && data) setNotices(data);
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.organization_id]);

  useEffect(() => {
    let cancelled = false;
    void fetchPersonalImpact()
      .then((value) => {
        if (!cancelled) setImpact(value);
      })
      .catch(() => {
        if (!cancelled) setImpact(null);
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.id]);

  useEffect(() => {
    let cancelled = false;
    void fetchAchievements()
      .then((value) => {
        if (!cancelled) setAchievements(value);
      })
      .catch(() => {
        if (!cancelled) setAchievements(null);
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.id]);

  const firstName = profile?.full_name?.split(' ')[0] ?? 'there';
  const notificationRows = notifications.data ?? [];
  const unreadCount = notificationRows.filter((item) => !item.read_at).length;

  const formatNotificationTime = (iso: string): string => {
    const elapsedMs = Date.now() - new Date(iso).getTime();
    const minutes = Math.max(1, Math.floor(elapsedMs / 60_000));
    if (minutes < 60) {
      return `${minutes} min ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return `${hours} h ago`;
    }
    return `${Math.floor(hours / 24)} d ago`;
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>R</Text>
          </View>
          <View>
            <Text style={styles.brandName}>GreenCommute</Text>
          </View>
          <View style={styles.topBarActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
              onPress={() => void notifications.refetch()}
              style={styles.notificationButton}
            >
              <Text style={styles.notificationIcon}>🔔</Text>
              {unreadCount > 0 ? (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Text>
                </View>
              ) : null}
            </Pressable>
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.topAvatar} />
            ) : (
              <View style={styles.topAvatarFallback}>
                <Text style={styles.avatarInitial}>{(profile?.full_name ?? 'R')[0]}</Text>
              </View>
            )}
          </View>
        </View>
        <View style={styles.greetingRow}>
          <View style={styles.greetingBlock}>
            <Text style={styles.greeting} accessibilityRole="header">
              Hello, {firstName}
            </Text>
            {organization?.name ? (
              <Text style={styles.orgName} numberOfLines={2}>
                {organization.name}
              </Text>
            ) : null}
          </View>
          <View style={styles.ratingCard}>
            <Text style={styles.ratingValue}>☆ {profile?.rating_avg?.toFixed(2) ?? '—'}</Text>
            <Text style={styles.ratingCaption}>{profile?.rating_count ?? 0} shared loops</Text>
          </View>
        </View>
      </View>

      {notificationRows.length > 0 ? (
        <Card
          title="Updates"
          subtitle={unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
        >
          {notificationRows.slice(0, 5).map((item) => (
            <View key={item.id} style={styles.notificationRow}>
              <View style={styles.notificationText}>
                <Text style={styles.notificationTitle}>{item.title}</Text>
                <Text style={styles.notificationBody}>{item.body}</Text>
              </View>
              <Text style={styles.notificationTime}>{formatNotificationTime(item.created_at)}</Text>
            </View>
          ))}
          {unreadCount > 0 ? (
            <Button
              label="Mark all read"
              variant="ghost"
              size="sm"
              loading={markRead.isPending}
              onPress={() => void markRead.mutateAsync()}
              style={styles.markRead}
            />
          ) : null}
        </Card>
      ) : null}

      <View style={styles.actionBar}>
        <View style={styles.actionCard}>
          <Text style={styles.actionTitle}>Find a Ride</Text>
          <Text style={styles.actionDescription}>Browse verified routes along your corridor</Text>
          <Button
            label="Find a Ride"
            onPress={() => navigation.navigate(routes.findRide)}
            style={styles.actionButton}
          />
        </View>
        <View style={styles.actionCard}>
          <Text style={styles.actionTitle}>Offer a Ride</Text>
          <Text style={styles.actionDescription}>Share empty seats and split fuel costs</Text>
          <Button
            label="Offer a Ride"
            variant="secondary"
            onPress={() => navigation.navigate(routes.offerRide)}
            style={styles.actionButtonSecondary}
          />
        </View>
      </View>

      {notices.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>Announcements</Text>
          {notices.map((notice) => (
            <Card key={notice.id}>
              <Text style={styles.actionTitle}>{notice.title}</Text>
              <Text style={styles.actionDescription}>{notice.body}</Text>
            </Card>
          ))}
        </View>
      ) : null}

      {impact ? (
        <Card title="Your estimated green impact" variant="elevated">
          <Text style={styles.impactHeadline}>
            {impact.labels.co2e}: {impact.netAvoidedCo2eKg.toFixed(2)} kg
          </Text>
          <Text style={styles.actionDescription}>
            {impact.labels.fuel}: {impact.netFuelSavedLitres.toFixed(2)} L · {impact.trips}{' '}
            completed shared trip{impact.trips === 1 ? '' : 's'}
          </Text>
          <Text style={styles.impactNote}>
            {impact.labels.uncertainty ?? 'Estimate; not direct measurement.'} Methodology{' '}
            {impact.methodologyVersion}.
          </Text>
        </Card>
      ) : null}

      {achievements ? (
        <Card title="Your GreenCommute achievements" variant="elevated">
          <Text style={styles.impactHeadline}>{achievements.points} points</Text>
          <Text style={styles.actionDescription}>
            {achievements.badges.length > 0
              ? achievements.badges
                  .map((badge) => badge.badges?.name ?? badge.badge_code)
                  .join(' · ')
              : 'Complete an eligible shared ride to earn your first badge.'}
          </Text>
          <Text style={styles.impactNote}>
            Points are awarded only for verified completed shared rides and are recorded in a
            server-authoritative ledger.
          </Text>
        </Card>
      ) : null}

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Your upcoming carpool</Text>
      </View>
      {isLoading ? (
        <Card padded={false} style={styles.upcomingCard}>
          <LoadingState message="Loading upcoming ride…" />
        </Card>
      ) : isError ? (
        <Card padded={false} style={styles.upcomingCard}>
          <ErrorState
            message={error instanceof Error ? error.message : 'Could not load your upcoming ride.'}
            onRetry={refetch}
          />
        </Card>
      ) : upcoming ? (
        <View style={styles.upcomingContent}>
          <View style={styles.upcomingStatus}>
            <Text style={styles.upcomingRole}>
              {upcoming.role === 'driver' ? 'Driving this carpool' : 'Riding this carpool'}
            </Text>
            {upcoming.role === 'rider' && upcoming.requestStatus ? (
              <Text style={styles.requestStatus}>{upcoming.requestStatus}</Text>
            ) : null}
          </View>
          <RideCard
            ride={upcoming.ride}
            subtitle={formatRelativeDeparture(upcoming.ride.departure_time)}
          />
          <Button
            label="View all rides"
            variant="ghost"
            size="sm"
            onPress={() => navigation.navigate(routes.myRides)}
          />
        </View>
      ) : (
        <Card padded={false} style={styles.upcomingCard}>
          <EmptyState
            title="No upcoming rides"
            description="Find a corridor match or offer spare seats to get started."
            actionLabel="Find a Ride"
            onAction={() => navigation.navigate(routes.findRide)}
          />
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    backgroundColor: colors.surface.background,
  },
  header: {
    gap: spacing.md,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandMark: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkText: {
    color: colors.brand.accent,
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.xl,
  },
  brandName: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.xl,
  },
  topBarActions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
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
  avatarInitial: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.xl,
    color: colors.brand.primary,
  },
  notificationButton: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notificationBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 16,
    height: 16,
    borderRadius: radius.full,
    paddingHorizontal: 3,
    backgroundColor: colors.state.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationBadgeText: {
    color: colors.text.inverse,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 9,
    lineHeight: 11,
  },
  notificationIcon: {
    color: colors.brand.primary,
    fontSize: typography.size.md,
  },
  notificationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  notificationText: {
    flex: 1,
    gap: 2,
  },
  notificationTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  notificationBody: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
  notificationTime: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  markRead: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
  },
  pilotLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },
  greeting: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
    letterSpacing: typography.letterSpacing.tight,
  },
  orgName: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    flexShrink: 1,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  greetingBlock: { flex: 1, flexShrink: 1, minWidth: 0, gap: spacing.xs },
  verifiedPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brand.accentSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  verifiedPillText: {
    color: colors.brand.accent,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
  },
  ratingCard: {
    backgroundColor: colors.brand.primarySoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  ratingValue: {
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.md,
  },
  ratingCaption: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
  },
  impactHeadline: {
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.lg,
  },
  impactNote: {
    color: colors.text.tertiary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
    marginTop: spacing.sm,
  },
  trustBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface.containerLow,
    borderWidth: 1,
    borderColor: colors.outline.light,
    borderRadius: radius.lg,
  },
  trustIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustIconText: { color: colors.brand.accent, fontSize: typography.size.lg },
  trustCopy: { flex: 1 },
  trustTitle: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.md,
  },
  trustSubtitle: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
  },
  trustBadge: {
    color: colors.brand.accent,
    backgroundColor: colors.brand.accentSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
  },
  actionBar: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionCard: {
    flex: 1,
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    minHeight: 220,
  },
  actionIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconText: { color: colors.brand.primary, fontSize: typography.size.xl },
  actionTitle: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.lg,
  },
  actionDescription: {
    flex: 1,
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
  actionButton: { minHeight: 44, paddingHorizontal: spacing.sm },
  actionButtonSecondary: { minHeight: 44, paddingHorizontal: spacing.sm },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    flex: 1,
    color: colors.text.primary,
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.xl,
  },
  confirmedPill: {
    backgroundColor: colors.brand.primarySoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  confirmedText: {
    color: colors.brand.accent,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
  },
  upcomingCard: {
    overflow: 'hidden',
  },
  upcomingContent: {
    gap: spacing.md,
  },
  upcomingStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
  },
  upcomingRole: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
    backgroundColor: colors.brand.primarySoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  requestStatus: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  accountHeader: {
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  safetyCard: {
    backgroundColor: colors.brand.primarySoft,
  },
  accountLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  accountSubLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.tertiary,
  },
  verificationSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
    flexWrap: 'wrap',
  },
  verificationHint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    flexShrink: 1,
  },
});
