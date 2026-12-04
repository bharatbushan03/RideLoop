import { useEffect, useRef, useState } from 'react';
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
import { RoadCameraView } from '@/features/navigation/RoadCameraView';
import { saveRoadPothole } from '@/services/navigation/potholes';
import type { RoadPothole } from '@/types/database';

type RoadFix = {
  latitude: number;
  longitude: number;
  accuracy: number;
  heading: number | null;
  speed: number | null;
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
  rideStatus: string;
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
  rideStatus,
  currentLocation,
  target,
  stopMarker,
  initialRegion,
}: LiveNavigationStageProps) {
  const cameraRef = useRef<CameraRef>(null);
  const [detectionMode, setDetectionMode] = useState<'accelerometer' | 'camera'>('accelerometer');
  const [sensorStatus, setSensorStatus] = useState<
    'monitoring' | 'waiting-location' | 'save-error' | null
  >(null);
  const { session } = useAuth();
  const { potholes, addPothole } = useRidePotholes(rideId);
  const locationRef = useRef(currentLocation);
  const sessionRef = useRef(session);
  locationRef.current = currentLocation;
  sessionRef.current = session;

  useEffect(() => {
    if (
      role !== 'driver' ||
      rideStatus !== 'in_progress' ||
      detectionMode !== 'accelerometer' ||
      !PotholeSensor
    ) {
      setSensorStatus(null);
      return undefined;
    }
    setSensorStatus('monitoring');
    const subscription = DeviceEventEmitter.addListener('potholeDetected', async ({ impact }) => {
      const location = locationRef.current;
      const userId = sessionRef.current?.user?.id;
      if (!userId || !location) {
        setSensorStatus('waiting-location');
        return;
      }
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
        setSensorStatus('monitoring');
      } catch {
        setSensorStatus('save-error');
      }
    });
    PotholeSensor.start();
    return () => {
      subscription.remove();
      PotholeSensor.stop();
    };
  }, [addPothole, detectionMode, rideId, role, rideStatus]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.hazardLine}>
        {potholes.length === 0 ? (
          'No potholes saved on this ride yet.'
        ) : (
          <>
            <Figure>{potholes.length}</Figure>
            {potholes.length === 1
              ? ' pothole saved on this ride.'
              : ' potholes saved on this ride.'}
          </>
        )}
      </Text>

      {role === 'driver' && rideStatus === 'in_progress' ? (
        <View style={styles.modeRow} accessibilityLabel="Pothole detection mode">
          <Button
            label="Accelerometer"
            variant={detectionMode === 'accelerometer' ? 'primary' : 'secondary'}
            size="sm"
            accessibilityState={{ selected: detectionMode === 'accelerometer' }}
            onPress={() => setDetectionMode('accelerometer')}
          />
          <Button
            label="Camera"
            variant={detectionMode === 'camera' ? 'primary' : 'secondary'}
            size="sm"
            accessibilityState={{ selected: detectionMode === 'camera' }}
            onPress={() => setDetectionMode('camera')}
          />
        </View>
      ) : null}
      {role === 'driver' && rideStatus === 'in_progress' && detectionMode === 'camera' ? (
        <View style={styles.cameraWrap}>
          <RoadCameraView
            rideId={rideId}
            rideStatus={rideStatus}
            location={currentLocation}
            target={target}
            potholes={potholes}
            onSaved={addPothole}
          />
        </View>
      ) : (
        <View style={styles.mapWrap}>
          <BaseMap
            ref={cameraRef}
            style={styles.map}
            androidView="texture"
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
      {sensorStatus ? (
        <Text style={styles.hazardLine} accessibilityLiveRegion="polite">
          {sensorStatus === 'monitoring'
            ? 'Accelerometer detection is active.'
            : sensorStatus === 'waiting-location'
              ? 'Waiting for GPS before saving a pothole.'
              : 'Could not save an accelerometer detection. Detection is still active.'}
        </Text>
      ) : role === 'driver' && rideStatus !== 'in_progress' ? (
        <Text style={styles.hazardLine}>
          Accelerometer detection starts automatically when the ride begins.
        </Text>
      ) : null}

      {detectionMode === 'accelerometer' && currentLocation ? (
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
  modeRow: { flexDirection: 'row', gap: spacing.sm },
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
  cameraWrap: {
    height: 520,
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
