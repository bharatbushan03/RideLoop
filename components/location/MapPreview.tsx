import { Image, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useRouteEstimate } from '@/hooks/use-route-estimate';
import { mapsService } from '@/services/maps';
import type { SelectedLocation } from '@/types/location';
import { formatRideRoute } from '@/utils/rides';

type MapPreviewProps = {
  start: SelectedLocation | null;
  end: SelectedLocation | null;
};

export function MapPreview({ start, end }: MapPreviewProps) {
  const { data: estimate, isLoading, isError } = useRouteEstimate(start, end);

  if (!start || !end) {
    return null;
  }

  const mapUrl =
    start && end
      ? mapsService.getStaticMapPreviewUrl(start, end, { width: 600, height: 240 })
      : null;

  return (
    <View style={styles.container} accessibilityRole="image">
      <View style={styles.header}>
        <Text style={styles.routeLabel}>{formatRideRoute(start.label, end.label)}</Text>
        {mapsService.isMock ? <Badge label="Mock preview" tone="warning" /> : null}
      </View>

      {mapUrl ? (
        <Image
          source={{ uri: mapUrl }}
          style={styles.mapImage}
          accessibilityLabel={`Route map from ${start.label} to ${end.label}`}
        />
      ) : (
        <View style={styles.mockMap}>
          <View style={styles.mockLine} />
          <View style={[styles.mockPin, styles.mockPinStart]}>
            <Text style={styles.mockPinText}>A</Text>
          </View>
          <View style={[styles.mockPin, styles.mockPinEnd]}>
            <Text style={styles.mockPinText}>B</Text>
          </View>
          <Text style={styles.mockHint}>Static map preview unavailable in mock mode</Text>
        </View>
      )}

      {isLoading ? (
        <LoadingState message="Calculating route distance…" />
      ) : estimate ? (
        <View style={styles.estimateRow}>
          <Text style={styles.estimate}>
            Distance: {estimate.distanceLabel}
            {estimate.durationLabel ? ` · ~${estimate.durationLabel}` : ''}
          </Text>
          {estimate.method === 'haversine' ? (
            <Text style={styles.estimateHint}>Straight-line estimate (A → B)</Text>
          ) : (
            <Text style={styles.estimateHint}>Driving estimate via OpenStreetMap</Text>
          )}
        </View>
      ) : isError ? (
        <Text style={styles.error}>Could not estimate route distance.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.backgroundElevated,
    borderWidth: 1,
    borderColor: colors.surface.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  routeLabel: {
    flex: 1,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  mapImage: {
    width: '100%',
    height: 180,
    borderRadius: radius.md,
    backgroundColor: colors.brand.primarySoft,
  },
  mockMap: {
    height: 180,
    borderRadius: radius.md,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  mockLine: {
    position: 'absolute',
    width: '60%',
    height: 3,
    backgroundColor: colors.brand.primary,
    opacity: 0.35,
    transform: [{ rotate: '-8deg' }],
  },
  mockPin: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockPinStart: {
    left: '18%',
    top: '58%',
  },
  mockPinEnd: {
    right: '18%',
    top: '32%',
  },
  mockPinText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.inverse,
  },
  mockHint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing['3xl'],
  },
  estimateRow: {
    gap: spacing.xxs,
  },
  estimate: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  estimateHint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
