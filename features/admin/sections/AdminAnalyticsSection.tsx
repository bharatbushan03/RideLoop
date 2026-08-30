import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { usePilotAnalytics } from '@/hooks/use-analytics';
import {
  ANALYTICS_EVENTS,
  ANALYTICS_EVENT_LABELS,
  ANALYTICS_RANGE_OPTIONS,
  type AnalyticsRange,
  type PilotAnalytics,
} from '@/types/analytics';

function formatPercent(rate: number | null): string {
  if (rate === null) {
    return '—';
  }
  return `${(rate * 100).toFixed(1)}%`;
}

function formatRating(rating: number | null): string {
  return rating === null ? '—' : rating.toFixed(2);
}

type MetricGroup = {
  title: string;
  items: { label: string; value: string }[];
};

function buildGroups(metrics: PilotAnalytics): MetricGroup[] {
  return [
    {
      title: 'Users',
      items: [
        { label: 'Registered users', value: String(metrics.registeredUsers) },
        { label: 'Verified users', value: String(metrics.verifiedUsers) },
        { label: 'Active drivers', value: String(metrics.activeDrivers) },
        { label: 'Active riders', value: String(metrics.activeRiders) },
        { label: 'Repeat users', value: String(metrics.repeatUsers) },
      ],
    },
    {
      title: 'Matching',
      items: [
        { label: 'Rides posted', value: String(metrics.ridesPosted) },
        { label: 'Ride requests', value: String(metrics.rideRequests) },
        { label: 'Successful matches', value: String(metrics.successfulMatches) },
        { label: 'Completed rides', value: String(metrics.completedRides) },
        { label: 'Cancellation rate', value: formatPercent(metrics.cancellationRate) },
      ],
    },
    {
      title: 'Supply & demand',
      items: [
        { label: 'Driver supply', value: String(metrics.driverSupply) },
        { label: 'Rider demand', value: String(metrics.riderDemand) },
        { label: 'Average rating', value: formatRating(metrics.averageRating) },
      ],
    },
  ];
}

export function AdminAnalyticsSection() {
  const [range, setRange] = useState<AnalyticsRange>('7d');
  const { data: metrics, isLoading } = usePilotAnalytics(range);

  if (isLoading) {
    return <LoadingState message="Loading analytics…" />;
  }

  if (!metrics) {
    return <EmptyState title="No analytics" description="Analytics are not available yet." />;
  }

  const events = ANALYTICS_EVENTS.map((event) => ({
    event,
    count: metrics.events[event] ?? 0,
  }));

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Pilot analytics</Text>
        <Badge tone="accent" label="Admins only" />
      </View>

      <View style={styles.rangeRow}>
        {ANALYTICS_RANGE_OPTIONS.map((option) => (
          <Button
            key={option.value}
            label={option.label}
            variant={range === option.value ? 'primary' : 'ghost'}
            size="sm"
            onPress={() => setRange(option.value)}
          />
        ))}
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

      <Card title="Event funnel">
        <View style={styles.funnel}>
          {events.map(({ event, count }) => (
            <View key={event} style={styles.funnelRow}>
              <Text style={styles.funnelLabel}>{ANALYTICS_EVENT_LABELS[event]}</Text>
              <Text style={styles.funnelValue}>{count}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Text style={styles.privacyNote}>
        Aggregates only — events are pseudonymous (opaque user IDs, no names, contacts, routes, or
        free text) and are never shown at the individual level. Metric definitions live in
        docs/analytics.md.
      </Text>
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
  rangeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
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
  funnel: {
    gap: spacing.xs,
  },
  funnelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xxs,
  },
  funnelLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  funnelValue: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  privacyNote: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
});
