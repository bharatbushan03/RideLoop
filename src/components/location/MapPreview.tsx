import { StyleSheet, Text, View } from 'react-native';
import { Marker, Polyline } from 'react-native-maps';

import { BaseMap } from '@/components/location/BaseMap';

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

  const latitude = (start.latitude + end.latitude) / 2;
  const longitude = (start.longitude + end.longitude) / 2;
  const latitudeDelta = Math.max(Math.abs(start.latitude - end.latitude) * 1.8, 0.04);
  const longitudeDelta = Math.max(Math.abs(start.longitude - end.longitude) * 1.8, 0.04);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.routeLabel}>{formatRideRoute(start.label, end.label)}</Text>
        {mapsService.isMock ? <Badge label="Mock preview" tone="warning" /> : null}
      </View>

      <BaseMap
        style={styles.mapImage}
        initialRegion={{ latitude, longitude, latitudeDelta, longitudeDelta }}
        scrollEnabled={false}
        zoomEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        accessibilityLabel={`Route map from ${start.label} to ${end.label}`}
      >
        <Marker
          coordinate={{ latitude: start.latitude, longitude: start.longitude }}
          title="Start"
          pinColor={colors.brand.primary}
        />
        <Marker
          coordinate={{ latitude: end.latitude, longitude: end.longitude }}
          title="Destination"
          pinColor={colors.state.error}
        />
        <Polyline
          coordinates={[
            { latitude: start.latitude, longitude: start.longitude },
            { latitude: end.latitude, longitude: end.longitude },
          ]}
          strokeColor={colors.brand.primary}
          strokeWidth={3}
        />
      </BaseMap>

      {isError ? <Text style={styles.error}>Could not estimate route distance.</Text> : null}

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
            <Text style={styles.estimateHint}>Route estimate via OpenStreetMap</Text>
          )}
        </View>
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
    overflow: 'hidden',
    backgroundColor: colors.brand.primarySoft,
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
