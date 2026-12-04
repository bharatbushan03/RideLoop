import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Alert, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/layout/BrandMark';
import { RideCard } from '@/components/rides/RideCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LogoutGlyph, PersonGlyph, PlusGlyph, SearchGlyph } from '@/components/ui/Glyph';
import { EmptyState } from '@/components/ui/EmptyState';
import { Figure } from '@/components/ui/Figure';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';

import { APP_CATEGORY, APP_NAME } from '@/constants/app';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useNotifications, useUpcomingRide } from '@/hooks/use-rides';
import { useHomeData } from '@/hooks/use-home';
import { useAuth } from '@/lib/auth-provider';
import type { RideFlowTabNavigationProp } from '@/navigation';
import { formatRelativeDeparture } from '@/utils/rides';

type HomeNavigationProp = RideFlowTabNavigationProp<'Home'>;

export function HomeOverview() {
  const navigation = useNavigation<HomeNavigationProp>();
  const insets = useSafeAreaInsets();
  const { profile, organization, logout } = useAuth();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { data: upcoming, isLoading, isError, error, refetch } = useUpcomingRide();
  const notifications = useNotifications();
  const { notices, impact, achievements } = useHomeData();

  const firstName = profile?.full_name?.split(' ')[0] ?? 'there';
  const notificationRows = notifications.data ?? [];
  const unreadCount = notificationRows.filter((item) => !item.read_at).length;
  const avatarInitial = (profile?.full_name ?? 'R')[0];

  const handleLogout = async () => {
    setLoggingOut(true);
    const result = await logout();
    setLoggingOut(false);
    if (!result.ok) {
      Alert.alert('Could not log out', result.error.message);
      return;
    }
    setAccountMenuOpen(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <BrandMark />
          <View>
            <Text style={styles.brandName}>{APP_NAME}</Text>
            <Text style={styles.brandCategory}>{APP_CATEGORY}</Text>
          </View>
          <View style={styles.topBarActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
              onPress={() => navigation.navigate(routes.notifications)}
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Account menu"
              accessibilityState={{ expanded: accountMenuOpen }}
              onPress={() => setAccountMenuOpen((open) => !open)}
              style={styles.avatarButton}
            >
              {profile?.avatar_url ? (
                <Image source={{ uri: profile.avatar_url }} style={styles.topAvatar} />
              ) : (
                <View style={styles.topAvatarFallback}>
                  <Text style={styles.avatarInitial}>{avatarInitial}</Text>
                </View>
              )}
            </Pressable>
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
            <Text style={styles.ratingValue}>
              <Text style={styles.ratingMark}>☆ </Text>
              <Figure size="hero">{profile?.rating_avg?.toFixed(2) ?? '—'}</Figure>
            </Text>
            <Text style={styles.ratingCaption}>
              <Figure>{profile?.rating_count ?? 0}</Figure>{' '}
              {(profile?.rating_count ?? 0) === 1 ? 'rating' : 'ratings'}
            </Text>
          </View>
        </View>
      </View>

      <Modal
        visible={accountMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAccountMenuOpen(false)}
      >
        <View style={styles.menuRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close account menu"
            style={styles.menuBackdrop}
            onPress={() => setAccountMenuOpen(false)}
          />
          <View style={[styles.accountMenu, { top: insets.top + 64 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Profile"
              onPress={() => {
                setAccountMenuOpen(false);
                navigation.navigate(routes.profile);
              }}
              style={styles.menuRow}
            >
              <View style={styles.menuIcon}>
                <PersonGlyph color={colors.brand.primary} size={16} />
              </View>
              <Text style={styles.menuLabel}>Profile</Text>
            </Pressable>
            <View style={styles.menuDivider} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Log out"
              disabled={loggingOut}
              onPress={() => void handleLogout()}
              style={styles.menuRow}
            >
              <View style={[styles.menuIcon, styles.menuIconDanger]}>
                <LogoutGlyph color={colors.state.error} size={16} />
              </View>
              <Text style={styles.menuLabelDanger}>{loggingOut ? 'Logging out…' : 'Log out'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <View style={styles.actionBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Find a ride"
          onPress={() => navigation.navigate(routes.findRide)}
          style={({ pressed }) => [
            styles.actionCard,
            styles.actionCardPrimary,
            pressed && styles.actionPressed,
          ]}
        >
          <View style={styles.actionIconOnPrimary}>
            <SearchGlyph color={colors.text.inverse} size={18} />
          </View>
          <Text style={styles.actionTitleOnPrimary}>Find a ride</Text>
          <Text style={styles.actionDescriptionOnPrimary}>
            See rides that match your route
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Offer a ride"
          onPress={() => navigation.navigate(routes.offerRide)}
          style={({ pressed }) => [styles.actionCard, pressed && styles.actionPressed]}
        >
          <View style={styles.actionIcon}>
            <PlusGlyph color={colors.brand.primary} size={18} />
          </View>
          <Text style={styles.actionTitle}>Offer a ride</Text>
          <Text style={styles.actionDescription}>Share a spare seat and split the cost</Text>
        </Pressable>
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
          <View style={styles.co2eRow}>
            <Text
              style={styles.co2eLabel}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            >
              {impact.labels.co2e}:
            </Text>
            <Text style={styles.co2eValue} numberOfLines={1}>
              {impact.netAvoidedCo2eKg.toFixed(2)} kg
            </Text>
          </View>
          <Text style={styles.actionDescription}>
            {impact.labels.fuel}: <Figure>{`${impact.netFuelSavedLitres.toFixed(2)} L`}</Figure>
          </Text>
          <Text style={styles.impactNote}>This is an estimate, not a direct measurement.</Text>
        </Card>
      ) : null}

      {achievements ? (
        <Card title="Your GreenCommute achievements" variant="elevated">
          <Text style={styles.impactHeadline}>
            <Figure size="hero">{achievements.points}</Figure> points
          </Text>
          <Text style={styles.actionDescription}>
            {achievements.badges.length > 0
              ? achievements.badges
                  .map((badge) => badge.badges?.name ?? badge.badge_code)
                  .join(' · ')
              : 'Finish a shared ride to earn your first badge.'}
          </Text>
          <Text style={styles.impactNote}>
            Points are added only after a completed shared ride is verified.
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open this ride in My Rides"
            onPress={() => navigation.navigate(routes.myRides)}
          >
            <RideCard
              ride={upcoming.ride}
              subtitle={formatRelativeDeparture(upcoming.ride.departure_time)}
            />
          </Pressable>
          <Button
            label="See all rides"
            variant="ghost"
            size="sm"
            onPress={() => navigation.navigate(routes.myRides)}
          />
        </View>
      ) : (
        <Card padded={false} style={styles.upcomingCard}>
          <EmptyState
            title="No upcoming rides"
            description="Find a ride, or offer a spare seat."
            descriptionStyle={styles.upcomingNote}
            actionLabel="Find a ride"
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
  brandName: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.xl,
  },
  brandCategory: {
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
  },
  topBarActions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarButton: {
    borderRadius: radius.full,
  },
  topAvatar: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
  },
  menuRoot: {
    flex: 1,
  },
  menuBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(19, 33, 28, 0.18)',
  },
  accountMenu: {
    position: 'absolute',
    right: spacing.gutter,
    minWidth: 180,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.backgroundElevated,
    borderWidth: 1,
    borderColor: colors.outline.light,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  menuIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconDanger: {
    backgroundColor: colors.state.errorSoft,
  },
  menuLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  menuLabelDanger: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.state.error,
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.outline.light,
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
  pilotLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },
  greeting: {
    ...typography.headline.md,
    color: colors.text.primary,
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
    backgroundColor: colors.surface.backgroundElevated,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline.light,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  ratingValue: {
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.md,
  },
  ratingMark: {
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
  co2eRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  co2eLabel: {
    flex: 1,
    flexShrink: 1,
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.md,
  },
  co2eValue: {
    flexShrink: 0,
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    lineHeight: 34,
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
    borderColor: colors.outline.light,
  },
  actionCardPrimary: {
    backgroundColor: colors.brand.primary,
    borderColor: colors.brand.primary,
  },
  actionPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconOnPrimary: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: {
    color: colors.text.primary,
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.md,
  },
  actionTitleOnPrimary: {
    color: colors.text.inverse,
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.md,
  },
  actionDescription: {
    color: colors.text.secondary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
  actionDescriptionOnPrimary: {
    color: 'rgba(255,255,255,0.82)',
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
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
  upcomingNote: {
    color: colors.text.tertiary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
    textAlign: 'center',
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
