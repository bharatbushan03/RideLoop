import { useEffect, useRef } from 'react';
import { DeviceEventEmitter, NativeModules, StyleSheet, Text, View } from 'react-native';
import { GeoJSONSource, Layer, Marker, type CameraRef } from '@maplibre/maplibre-react-native';

import { BaseMap } from '@/components/location/BaseMap';
import { Button } from '@/components/ui/Button';
import { Figure } from '@/components/ui/Figure';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useRidePotholes } from '@/hooks/use-ride-potholes';
import { useAuth } from '@/lib/auth-provider';
import { saveRoadPothole } from '@/services/navigation/potholes';
import type { RoadPothole } from '@/types/database';

type RoadFix = {
  latitude: number;
  longitude: number;
  heading: number | null;
};

type NavigationTarget = {
  latitude: number;
  longitude: number;
  label: string;
};

const { PotholeSensor } = NativeModules;

type LiveNavigationStageProps = {
  rideId: string;
  role: 'driver' | 'rider';
  currentLocation: RoadFix | null;
  target: NavigationTarget | null;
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
  currentLocation,
  target,
  stopMarker,
  initialRegion,
}: LiveNavigationStageProps) {
  const cameraRef = useRef<CameraRef>(null);
  const { session } = useAuth();
  const { potholes, addPothole } = useRidePotholes(rideId);
  const locationRef = useRef(currentLocation);
  const sessionRef = useRef(session);
  locationRef.current = currentLocation;
  sessionRef.current = session;

  useEffect(() => {
    if (role !== 'driver' || !PotholeSensor) return undefined;
    PotholeSensor.start();
    const subscription = DeviceEventEmitter.addListener('potholeDetected', async ({ impact }) => {
      const location = locationRef.current;
      const userId = sessionRef.current?.user?.id;
      if (!userId || !location) return;
      try {
        const row = await saveRoadPothole({
          rideId,
          detectedBy: userId,
          latitude: location.latitude,
          longitude: location.longitude,
          headingDeg: location.heading,
          confidence: Math.min(1, Math.max(0, Number(impact) / 4)),
          frameX: 0.5,
          frameY: 0.5,
          frameWidth: 0.05,
          frameHeight: 0.05,
        });
        if (row !== 'duplicate') addPothole(row);
      } catch {
        // Sensor detection must not interrupt live navigation.
      }
    });
    return () => {
      subscription.remove();
      PotholeSensor.stop();
    };
  }, [addPothole, rideId, role]);

  return (
    <View style={styles.wrap}>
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

      {currentLocation ? (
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
