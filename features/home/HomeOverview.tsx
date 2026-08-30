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
import { spacing } from '@/constants/spacing';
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
        <Text style={styles.pilotLabel}>{formatPilotLabel(env.pilotName)}</Text>
        <Text style={styles.greeting} accessibilityRole="header">
          Hi, {firstName}
        </Text>
        <Text style={styles.subtitle}>
          {profile?.role_hint
            ? `You're set up to ${roleHintLabel(profile.role_hint).toLowerCase()}.`
            : 'Welcome to RideLoop.'}
        </Text>
      </View>

      <View style={styles.actionBar}>
        <Button
          label="Find a Ride"
          fullWidth
          onPress={() => navigation.navigate(routes.findRide)}
          style={styles.actionButton}
        />
        <Button
          label="Offer a Ride"
          variant="secondary"
          fullWidth
          onPress={() => navigation.navigate(routes.offerRide)}
          style={styles.actionButtonSecondary}
        />
      </View>

      <Card title="Upcoming ride" subtitle="Your next trip as a driver or rider">
        {isLoading ? (
          <LoadingState message="Loading upcoming ride…" />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Could not load your upcoming ride.'}
            onRetry={() => void refetch()}
          />
        ) : upcoming ? (
          <View style={styles.upcomingContent}>
            <Text style={styles.upcomingRole}>
              {upcoming.role === 'driver' ? 'You are driving' : 'You are riding'}
              {upcoming.role === 'rider' ? ` · Request ${upcoming.requestStatus}` : ''}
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

      <Card title="Your account" subtitle={`Rating & verification`}>
        <View style={styles.accountHeader}>
          <Text style={styles.accountLabel}>Rating: {ratingLabel}</Text>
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
    gap: spacing.xl,
    padding: spacing.xl,
    backgroundColor: colors.surface.background,
  },
  header: {
    gap: spacing.xs,
    alignItems: 'center',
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
    fontSize: typography.size['3xl'],
    color: colors.text.primary,
    letterSpacing: typography.letterSpacing.tight,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
  },
  actionBar: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  actionButton: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonSecondary: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surface.border,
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
  },
  verificationHint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
});
