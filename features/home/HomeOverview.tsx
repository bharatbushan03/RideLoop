import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { StyleSheet, Text, View } from 'react-native';

import { RideCard } from '@/components/rides/RideCard';
import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';

import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useUpcomingRide } from '@/hooks/use-rides';
import { useAuth } from '@/lib/auth-provider';
import { env } from '@/lib/env';
import type { TabParamList } from '@/src/navigation';
import { formatPilotLabel } from '@/utils/format';
import { formatRelativeDeparture } from '@/utils/rides';
import { roleHintLabel } from '@/utils/profile';

type HomeNavigationProp = BottomTabNavigationProp<TabParamList, 'Home'>;

export function HomeOverview() {
  const navigation = useNavigation<HomeNavigationProp>();
  const { profile } = useAuth();
  const { data: upcoming, isLoading, isError, error, refetch } = useUpcomingRide();

  const firstName = profile?.full_name?.split(' ')[0] ?? 'there';
  const identityStatus = profile?.verification_status ?? 'unverified';
  const ratingLabel =
    profile && profile.rating_count > 0
      ? `${profile.rating_avg.toFixed(1)} · ${profile.rating_count} rating${profile.rating_count === 1 ? '' : 's'}`
      : 'No ratings yet';

  const roleHint = profile?.role_hint;
  const professionLabel = roleHint ? roleHintLabel(roleHint) : null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>R</Text>
          </View>
          <View>
            <Text style={styles.brandName}>RideLoop</Text>
            <Text style={styles.pilotLabel}>{formatPilotLabel(env.pilotName)}</Text>
          </View>
          <View style={styles.notificationDot}>
            <Text style={styles.notificationIcon}>•</Text>
          </View>
        </View>
        <View style={styles.greetingRow}>
          <View style={styles.greetingBlock}>
            <Text style={styles.greeting} accessibilityRole="header">
              Hello, {firstName}
            </Text>
            <View style={styles.verifiedPill}>
              <Text style={styles.verifiedPillText}>✓ Verified community carpooler</Text>
            </View>
          </View>
          <View style={styles.ratingCard}>
            <Text style={styles.ratingValue}>☆ {profile?.rating_avg?.toFixed(2) ?? '—'}</Text>
            <Text style={styles.ratingCaption}>{profile?.rating_count ?? 0} shared loops</Text>
          </View>
        </View>
      </View>

      <View style={styles.trustBanner}>
        <View style={styles.trustIcon}>
          <Text style={styles.trustIconText}>✓</Text>
        </View>
        <View style={styles.trustCopy}>
          <Text style={styles.trustTitle}>Identity verified & trusted</Text>
          <Text style={styles.trustSubtitle}>Co-travelers see your verified profile</Text>
        </View>
        <Text style={styles.trustBadge}>ID verified</Text>
      </View>

      <View style={styles.actionBar}>
        <View style={styles.actionCard}>
          <View style={styles.actionIcon}>
            <Text style={styles.actionIconText}>⌕</Text>
          </View>
          <Text style={styles.actionTitle}>Find a Ride</Text>
          <Text style={styles.actionDescription}>Browse verified routes along your corridor</Text>
          <Button
            label="Find a Ride"
            onPress={() => navigation.navigate(routes.findRide)}
            style={styles.actionButton}
          />
        </View>
        <View style={styles.actionCard}>
          <View style={styles.actionIcon}>
            <Text style={styles.actionIconText}>＋</Text>
          </View>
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

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Your upcoming carpool</Text>
        <View style={styles.confirmedPill}>
          <Text style={styles.confirmedText}>● Confirmed</Text>
        </View>
      </View>
      <Card padded={false} style={styles.upcomingCard}>
        {isLoading ? (
          <LoadingState message="Loading upcoming ride…" />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Could not load your upcoming ride.'}
            onRetry={refetch}
          />
        ) : upcoming ? (
          <View style={styles.upcomingContent}>
            <Text style={styles.upcomingRole}>
              {upcoming.role === 'driver' ? 'You are driving' : 'You are riding'}
              {upcoming.role === 'rider' && upcoming.requestStatus
                ? ` · Request ${upcoming.requestStatus}`
                : ''}
            </Text>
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
          <EmptyState
            title="No upcoming rides"
            description="Find a corridor match or offer spare seats to get started."
            actionLabel="Find a Ride"
            onAction={() => navigation.navigate(routes.findRide)}
          />
        )}
      </Card>

      <Card
        title="Trust & Safety Hub"
        subtitle="Community standards for verified corridors"
        style={styles.safetyCard}
      >
        <View style={styles.accountHeader}>
          <Text style={styles.accountLabel}>Rating: {ratingLabel}</Text>
          <VerificationStatusBadge status={identityStatus} />
          {profile?.pilot_cohort ? (
            <Text style={styles.accountSubLabel}>Pilot cohort: {profile.pilot_cohort}</Text>
          ) : null}
          {professionLabel && (
            <Text style={styles.accountSubLabel}>Profession: {professionLabel}</Text>
          )}
        </View>
        <View style={styles.verificationSection}>
          <VerificationStatusBadge status={identityStatus} />
          <Text style={styles.verificationHint}>
            {identityStatus === 'verified'
              ? 'Identity verified on backend'
              : 'Complete identity verification in Profile'}
          </Text>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    padding: spacing.md,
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
  notificationDot: {
    marginLeft: 'auto',
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationIcon: {
    color: colors.brand.primary,
    fontSize: typography.size.xl,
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
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  greetingBlock: { flex: 1, gap: spacing.xs },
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
  trustBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.brand.primaryMuted,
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
    color: colors.text.inverse,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.md,
  },
  trustSubtitle: {
    color: colors.brand.primarySoft,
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
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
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
  upcomingRole: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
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
