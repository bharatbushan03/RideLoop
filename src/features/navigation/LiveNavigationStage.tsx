import { useEffect, useRef, useState, type ComponentType } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GeoJSONSource, Layer, Marker, type CameraRef } from '@maplibre/maplibre-react-native';

import { BaseMap } from '@/components/location/BaseMap';
import { Button } from '@/components/ui/Button';
import { Figure } from '@/components/ui/Figure';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { RoadCameraProps } from '@/features/navigation/RoadCameraView';
import { useRidePotholes } from '@/hooks/use-ride-potholes';
import type { RoadPothole } from '@/types/database';

type NavigationMode = 'map' | 'camera';

type LiveNavigationStageProps = {
  rideId: string;
  role: 'driver' | 'rider';
  rideStatus: string;
  currentLocation: RoadCameraProps['location'];
  target: RoadCameraProps['target'];
  stopMarker: 'P' | 'B';
  initialRegion: {
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
  };
};

export function LiveNavigationStage({
  rideId,
  role,
  rideStatus,
  currentLocation,
  target,
  stopMarker,
  initialRegion,
}: LiveNavigationStageProps) {
  const cameraRef = useRef<CameraRef>(null);
  const { height } = useWindowDimensions();
  const { potholes, addPothole } = useRidePotholes(rideId);
  const [mode, setMode] = useState<NavigationMode>('map');
  const [CameraPane, setCameraPane] = useState<ComponentType<RoadCameraProps> | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const cameraHeight = Math.max(560, Math.round(height * 0.72));

  useEffect(() => {
    if (mode !== 'camera' || CameraPane || cameraError) return undefined;
    let mounted = true;
    import('@/features/navigation/RoadCameraView')
      .then((module) => {
        if (mounted) setCameraPane(() => module.RoadCameraView);
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        setCameraError(
          error instanceof Error
            ? error.message
            : 'Rebuild the app to open the road camera.',
        );
      });
    return () => {
      mounted = false;
    };
  }, [CameraPane, cameraError, mode]);

  return (
    <View style={styles.wrap}>
      {role === 'driver' ? (
        <SegmentedTabs
          options={[
            { key: 'map', label: 'Map' },
            { key: 'camera', label: 'Camera', count: potholes.length > 0 ? potholes.length : undefined },
          ]}
          value={mode}
          onChange={setMode}
        />
      ) : null}

      <Text style={styles.hazardLine}>
        {potholes.length === 0 ? (
          'No potholes saved on this ride yet.'
        ) : (
          <>
            <Figure>{potholes.length}</Figure>
            {potholes.length === 1 ? ' pothole saved on this ride.' : ' potholes saved on this ride.'}
          </>
        )}
      </Text>

      {mode === 'camera' && role === 'driver' ? (
        <View style={[styles.stage, { height: cameraHeight }]} collapsable={false}>
          {cameraError ? (
            <Text style={styles.cameraError}>{cameraError}</Text>
          ) : CameraPane ? (
            <CameraPane
              rideId={rideId}
              rideStatus={rideStatus}
              location={currentLocation}
              target={target}
              potholes={potholes}
              onSaved={addPothole}
            />
          ) : (
            <Text style={styles.cameraError}>Opening the back camera…</Text>
          )}
        </View>
      ) : (
        <View style={styles.mapWrap}>
          <BaseMap
            ref={cameraRef}
            style={styles.map}
            initialRegion={initialRegion}
            accessibilityLabel="Live ride map"
          >
            {currentLocation ? (
              <Marker
                lngLat={[currentLocation.longitude, currentLocation.latitude]}
                id="driver-location"
                anchor="center"
              >
                <View
                  style={[
                    styles.driverMarker,
                    currentLocation.heading != null
                      ? { transform: [{ rotate: `${currentLocation.heading}deg` }] }
                      : null,
                  ]}
                >
                  <Text style={styles.driverMarkerText}>▲</Text>
                </View>
              </Marker>
            ) : null}
            {target ? (
              <Marker lngLat={[target.longitude, target.latitude]} id="next-stop" anchor="center">
                <View style={styles.targetMarker}>
                  <Text style={styles.targetText}>{stopMarker}</Text>
                </View>
              </Marker>
            ) : null}
            {potholes.map((pothole) => (
              <PotholeMarker key={pothole.id} pothole={pothole} />
            ))}
            {currentLocation && target ? (
              <GeoJSONSource
                id="live-route-source"
                data={{
                  type: 'Feature',
                  properties: {},
                  geometry: {
                    type: 'LineString',
                    coordinates: [
                      [currentLocation.longitude, currentLocation.latitude],
                      [target.longitude, target.latitude],
                    ],
                  },
                }}
              >
                <Layer
                  id="live-route-line"
                  type="line"
                  source="live-route-source"
                  paint={{ 'line-color': colors.brand.primary, 'line-width': 4 }}
                />
              </GeoJSONSource>
            ) : null}
          </BaseMap>
        </View>
      )}

      {mode === 'map' && currentLocation ? (
        <Button
          label="Recenter on vehicle"
          variant="ghost"
          size="sm"
          onPress={() =>
            cameraRef.current?.flyTo({
              center: [currentLocation.longitude, currentLocation.latitude],
              duration: 500,
            })
          }
        />
      ) : null}
    </View>
  );
}

function PotholeMarker({ pothole }: { pothole: RoadPothole }) {
  return (
    <Marker
      lngLat={[pothole.longitude, pothole.latitude]}
      id={`pothole-${pothole.id}`}
      anchor="center"
    >
      <View style={styles.potholeMarker}>
        <Text style={styles.potholeMarkerText}>!</Text>
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  hazardLine: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  stage: {
    overflow: 'hidden',
    borderRadius: radius.lg,
    backgroundColor: '#101614',
  },
  cameraError: {
    flex: 1,
    padding: spacing.md,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.inverse,
  },
  mapWrap: {
    height: 340,
    overflow: 'hidden',
    borderRadius: radius.lg,
    backgroundColor: colors.brand.primarySoft,
  },
  map: { ...StyleSheet.absoluteFill },
  driverMarker: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.surface.background,
  },
  driverMarkerText: { color: colors.text.inverse, fontSize: 18 },
  targetMarker: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.state.error,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface.background,
  },
  targetText: { color: colors.text.inverse, fontFamily: typography.fontFamily.sansBold },
  potholeMarker: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.state.warning,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface.background,
  },
  potholeMarkerText: {
    color: colors.text.inverse,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.sm,
  },
});
