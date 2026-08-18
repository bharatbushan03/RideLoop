import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAdminPilotMetrics } from '@/hooks/use-pilot';
import type { PilotMetrics } from '@/types/pilot';

type MetricGroup = {
  title: string;
  items: { label: string; value: number }[];
};

function buildGroups(metrics: PilotMetrics): MetricGroup[] {
  return [
    {
      title: 'Users',
      items: [
        { label: 'Total', value: metrics.users.total },
        { label: 'Active (approved)', value: metrics.users.active },
        { label: 'Pending approval', value: metrics.users.invited },
        { label: 'Suspended', value: metrics.users.suspended },
        { label: 'Banned', value: metrics.users.banned },
        { label: 'Admins', value: metrics.users.admins },
        { label: 'Drivers', value: metrics.users.drivers },
        { label: 'Riders', value: metrics.users.riders },
        { label: 'Joined last 7d', value: metrics.users.joinedLast7d },
        { label: 'Signed in last 7d', value: metrics.users.signedInLast7d },
      ],
    },
    {
      title: 'Rides',
      items: [
        { label: 'Total', value: metrics.rides.total },
        { label: 'Active', value: metrics.rides.active },
        { label: 'Completed', value: metrics.rides.completed },
        { label: 'Cancelled', value: metrics.rides.cancelled },
        { label: 'Published last 7d', value: metrics.rides.publishedLast7d },
      ],
    },
    {
      title: 'Ride requests',
      items: [
        { label: 'Total', value: metrics.rideRequests.total },
        { label: 'Pending', value: metrics.rideRequests.pending },
        { label: 'Accepted', value: metrics.rideRequests.accepted },
        { label: 'Rejected', value: metrics.rideRequests.rejected },
        { label: 'Cancelled', value: metrics.rideRequests.cancelled },
        { label: 'Last 7d', value: metrics.rideRequests.last7d },
      ],
    },
    {
      title: 'Verifications',
      items: [
        { label: 'Identity pending', value: metrics.verifications.identityPending },
        { label: 'Identity verified', value: metrics.verifications.identityVerified },
        { label: 'Driver items pending', value: metrics.verifications.driverItemsPending },
        { label: 'Driver items verified', value: metrics.verifications.driverItemsVerified },
      ],
    },
    {
      title: 'Invitations',
      items: [
        { label: 'Total', value: metrics.invitations.total },
        { label: 'Pending', value: metrics.invitations.pending },
        { label: 'Used', value: metrics.invitations.used },
        { label: 'Revoked', value: metrics.invitations.revoked },
        { label: 'Expired', value: metrics.invitations.expired },
      ],
    },
  ];
}

export function AdminMetricsSection() {
  const { data: metrics, isLoading } = useAdminPilotMetrics();

  if (isLoading) {
    return <LoadingState message="Loading pilot metrics…" />;
  }

  if (!metrics) {
    return <EmptyState title="No metrics" description="Metrics are not available yet." />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Pilot metrics</Text>
        <Badge tone="accent" label={`Mode: ${metrics.pilotMode}`} />
      </View>

      {buildGroups(metrics).map((group) => (
        <Card key={group.title} title={group.title}>
          <View style={styles.grid}>
            {group.items.map((item) => (
              <View key={item.label} style={styles.metric}>
                <Text style={styles.metricValue}>{item.value}</Text>
                <Text style={styles.metricLabel}>{item.label}</Text>
              </View>
            ))}
          </View>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size.lg,
    color: colors.text.primary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metric: {
    minWidth: 96,
    gap: spacing.xs,
  },
  metricValue: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  metricLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
});
