import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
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
import { fetchDrivingGuidance } from '@/services/navigation/guidance';
import {
  displayRoutePoints,
  distanceToRouteMeters,
  remainingRoutePoints,
  routeCellKey,
  type DrivingGuidance,
} from '@/services/navigation/guidance-model';
import { readCachedRoute } from '@/services/navigation/route-cache';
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

const RoadCameraView = lazy(async () => ({
  default: (await import('@/features/navigation/RoadCameraView')).RoadCameraView,
}));

type LiveNavigationStageProps = {
  rideId: string;
  role: 'driver' | 'rider';
  rideStatus: string;
  currentLocation: RoadFix | null;
  plannedOrigin: { latitude: number; longitude: number } | null;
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
  plannedOrigin,
  target,
  stopMarker,
  initialRegion,
}: LiveNavigationStageProps) {
  const cameraRef = useRef<CameraRef>(null);
  const [detectionMode, setDetectionMode] = useState<'accelerometer' | 'camera'>('accelerometer');
  const [mapReady, setMapReady] = useState(false);
  const [guidance, setGuidance] = useState<DrivingGuidance | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [sensorStatus, setSensorStatus] = useState<
    'monitoring' | 'waiting-location' | 'save-error' | null
  >(null);
  const { session } = useAuth();
  const { potholes, addPothole } = useRidePotholes(rideId);
  const locationRef = useRef(currentLocation);
  const sessionRef = useRef(session);
  const targetRef = useRef(target);
  locationRef.current = currentLocation;
  sessionRef.current = session;
  targetRef.current = target;

  const targetKey = target ? `${target.latitude.toFixed(5)},${target.longitude.toFixed(5)}` : '';
  const guidanceRef = useRef(guidance);
  guidanceRef.current = guidance;
  const routedCellRef = useRef('');
  const offRouteAttemptRef = useRef('');
  const flightRef = useRef<string | null>(null);
  const latitude = currentLocation?.latitude ?? plannedOrigin?.latitude;
  const longitude = currentLocation?.longitude ?? plannedOrigin?.longitude;
  const heading = currentLocation?.heading;
  const usingPlannedOrigin = currentLocation == null && plannedOrigin != null;
  const loggedWait = useRef(false);

  useEffect(() => {
    const destination = targetRef.current;
    if (latitude == null || longitude == null || !destination) {
      if (!loggedWait.current) {
        loggedWait.current = true;
        // #region agent log
        fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'C',location:'LiveNavigationStage.tsx:route-effect',message:'route waiting',data:{hasGps:latitude!=null,hasTarget:destination!=null},timestamp:Date.now()})}).catch(()=>{});
        // #endregion
      }
      setGuidance(null);
      setRouteLoading(false);
      routedCellRef.current = '';
      offRouteAttemptRef.current = '';
      flightRef.current = null;
      return;
    }

    const origin = { latitude, longitude };
    if (usingPlannedOrigin && !loggedWait.current) {
      loggedWait.current = true;
      // #region agent log
      fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',runId:'post-fix',hypothesisId:'C',location:'LiveNavigationStage.tsx:route-effect',message:'route started from ride start',data:{hasGps:false,hasTarget:true},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
    }
    const cell = routeCellKey(origin, destination);
    const active = guidanceRef.current;
    const offRoute =
      active != null &&
      active.points.length >= 2 &&
      distanceToRouteMeters(active.points, origin) > 80 &&
      offRouteAttemptRef.current !== cell;
    const cached = readCachedRoute(origin, destination);
    if (cached && (!active || active.points.length < 2)) {
      setGuidance(cached);
    }

    if (cell === routedCellRef.current && !offRoute) {
      setRouteLoading(false);
      return;
    }

    const flightKey = offRoute ? `${cell}:off-route` : cell;
    if (flightRef.current === flightKey) return;

    flightRef.current = flightKey;
    setRouteLoading(true);
    void fetchDrivingGuidance(origin, destination, { refresh: offRoute }).then((next) => {
      if (flightRef.current !== flightKey) return;
      flightRef.current = null;
      if (next && next.points.length >= 2) {
        setGuidance(next);
        routedCellRef.current = cell;
        if (flightKey.endsWith(':off-route')) offRouteAttemptRef.current = cell;
      }
      setRouteLoading(false);
    });
  }, [latitude, longitude, rideId, targetKey, usingPlannedOrigin]);

  const lastCameraMove = useRef(0);
  useEffect(() => {
    if (!mapReady || latitude == null || longitude == null) return;
    const now = Date.now();
    if (now - lastCameraMove.current < 700) return;
    lastCameraMove.current = now;
    try {
      cameraRef.current?.easeTo({
        center: [longitude, latitude],
        zoom: 16,
        ...(heading != null && heading >= 0 ? { bearing: heading } : {}),
        duration: 450,
      });
    } catch {
      // The native map can reject a camera update while its view is still attaching.
    }
  }, [heading, latitude, longitude, mapReady]);

  const routeCoordinates = useMemo(() => {
    if (!guidance || guidance.points.length < 2) return [];
    const points = displayRoutePoints(
      currentLocation ? remainingRoutePoints(guidance.points, currentLocation) : guidance.points,
    );
    return points.map((point) => [point.longitude, point.latitude]);
  }, [currentLocation, guidance]);

  useEffect(() => {
    if (role !== 'driver' || rideStatus !== 'in_progress' || !PotholeSensor) {
      setSensorStatus(null);
      return undefined;
    }
    setSensorStatus('monitoring');
    const subscription = DeviceEventEmitter.addListener('potholeDetected', async ({ impact }) => {
      // #region agent log
      fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',runId:'post-fix',hypothesisId:'H3',location:'LiveNavigationStage.tsx:potholeDetected',message:'accelerometer event reached JS',data:{impact:Number(impact)},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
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
  }, [addPothole, rideId, role, rideStatus]);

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
        <>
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
              onPress={() => {
                // #region agent log
                fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'H1',location:'LiveNavigationStage.tsx:camera-button',message:'camera mode selected',data:{rideStatus},timestamp:Date.now()})}).catch(()=>{});
                // #endregion
                setDetectionMode('camera');
              }}
            />
          </View>
          <Text style={styles.hazardLine}>
            {detectionMode === 'camera'
              ? 'Camera checks the road locally about every 1.5 seconds; frames are not saved. Accelerometer sensing is also active.'
              : 'Camera scanning is off. Accelerometer impact sensing is active.'}
          </Text>
        </>
      ) : null}
      <View style={styles.mapWrap}>
        <BaseMap
          ref={cameraRef}
          style={styles.map}
          androidView="texture"
          initialRegion={initialRegion}
          onMapReady={() => {
            // #region agent log
            fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'E',location:'LiveNavigationStage.tsx:onMapReady',message:'map ready',data:{hasRoute:routeCoordinates.length>=2},timestamp:Date.now()})}).catch(()=>{});
            // #endregion
            setMapReady(true);
          }}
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
          {mapReady && routeCoordinates.length >= 2 ? (
            <GeoJSONSource
              id="live-route-source"
              data={{
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'LineString',
                  coordinates: routeCoordinates,
                },
              }}
            >
              <Layer
                id="live-route-outline"
                type="line"
                source="live-route-source"
                paint={{ 'line-color': '#FFFFFF', 'line-width': 10, 'line-opacity': 0.95 }}
              />
              <Layer
                id="live-route-line"
                type="line"
                source="live-route-source"
                paint={{ 'line-color': '#4285F4', 'line-width': 6 }}
              />
            </GeoJSONSource>
          ) : null}
        </BaseMap>
      </View>
      {target ? (
        <Text style={styles.hazardLine} accessibilityLiveRegion="polite">
          {routeLoading
            ? 'Updating the closest road path…'
            : !currentLocation
              ? 'Waiting for GPS to calculate a road route.'
              : guidance && guidance.points.length >= 2
                ? 'Blue line is the closest road path from your position to the next stop. It updates as you move.'
                : 'Road route unavailable. Check your connection and map service.'}
        </Text>
      ) : null}
      {role === 'driver' && rideStatus === 'in_progress' && detectionMode === 'camera' ? (
        <View style={styles.cameraWrap}>
          <Suspense fallback={null}>
            <RoadCameraView
              rideId={rideId}
              rideStatus={rideStatus}
              location={currentLocation}
              target={target}
              guidance={guidance}
              potholes={potholes}
              onSaved={addPothole}
            />
          </Suspense>
        </View>
      ) : null}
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
    height: 300,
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
