import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { decode as decodeJpeg } from 'jpeg-js';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
  type CameraDeviceFormat,
} from 'react-native-vision-camera';

import { Button } from '@/components/ui/Button';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { PotholeOverlay } from '@/features/navigation/PotholeOverlay';
import { TurnGuideOverlay } from '@/features/navigation/TurnGuideOverlay';
import { useAuth } from '@/lib/auth-provider';
import { bearingDegrees, normalizeDegrees, type LatLng } from '@/services/navigation/geo';
import { pickTurnCue, type DrivingGuidance } from '@/services/navigation/guidance-model';
import { detectPotholesFromRgba, type PotholeHit } from '@/services/navigation/pothole-detector';
import { nearbyPothole, saveRoadPothole } from '@/services/navigation/potholes';
import type { RoadPothole } from '@/types/database';
import { haversineDistanceMeters } from '@/utils/route';

export type RoadFix = LatLng & {
  accuracy: number;
  heading: number | null;
  speed: number | null;
};

export type RoadCameraProps = {
  rideId: string;
  rideStatus: string;
  location: RoadFix | null;
  target: (LatLng & { label: string }) | null;
  guidance: DrivingGuidance | null;
  potholes: RoadPothole[];
  onSaved: (row: RoadPothole) => void;
};

type ScanStatus =
  'scanning' | 'found' | 'saved' | 'duplicate' | 'weak-gps' | 'not-started' | 'paused';

const SCAN_INTERVAL_MS = 1500;
const SAVE_ACCURACY_M = 40;

function previewFps(format: CameraDeviceFormat | undefined): [number, number] | undefined {
  if (!format) return undefined;
  const upper = Math.min(format.maxFps, 30);
  const lower = Math.min(upper, Math.max(format.minFps, 24));
  return [lower, upper];
}

function base64ToBytes(value: string): Uint8Array {
  const binary = ReactNativeBlobUtil.base64.decode(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function samePatch(left: PotholeHit, right: PotholeHit): boolean {
  const dx = left.x + left.width / 2 - (right.x + right.width / 2);
  const dy = left.y + left.height / 2 - (right.y + right.height / 2);
  return Math.hypot(dx, dy) < 0.12;
}

export function RoadCameraView({
  rideId,
  rideStatus,
  location,
  target,
  guidance,
  potholes,
  onSaved,
}: RoadCameraProps) {
  const { session } = useAuth();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const cameraRef = useRef<Camera>(null);
  const device = useCameraDevice('back', {
    physicalDevices: ['wide-angle-camera'],
  });
  const previewAspect =
    Math.max(560, windowHeight * 0.72) / Math.max(windowWidth - spacing.gutter * 2, 1);
  const format = useCameraFormat(device, [
    { videoAspectRatio: previewAspect },
    { fps: 30 },
    { videoResolution: { width: 1280, height: 720 } },
  ]);
  const { hasPermission, requestPermission } = useCameraPermission();
  const [asked, setAsked] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [devicesReady, setDevicesReady] = useState(false);
  const [hits, setHits] = useState<PotholeHit[]>([]);
  const [status, setStatus] = useState<ScanStatus>('scanning');
  const locationRef = useRef(location);
  const potholesRef = useRef(potholes);
  const previousFix = useRef<RoadFix | null>(null);
  const course = useRef<number | null>(null);
  const streak = useRef<{ count: number; hit: PotholeHit | null }>({ count: 0, hit: null });
  const saving = useRef(false);
  const headingRef = useRef<number | null>(null);
  locationRef.current = location;
  potholesRef.current = potholes;
  const loggedMount = useRef(false);
  if (!loggedMount.current) {
    loggedMount.current = true;
    // #region agent log
    fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'H1',location:'RoadCameraView.tsx:mount',message:'camera view module mounted',data:{hasPermission,hasDevice:device!=null,hasFormat:format!=null},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
  }

  if (location && previousFix.current) {
    const moved = haversineDistanceMeters(previousFix.current, location);
    if (moved > 5) course.current = bearingDegrees(previousFix.current, location);
  }
  if (location) previousFix.current = location;

  const heading =
    location?.heading != null && location.heading >= 0
      ? normalizeDegrees(location.heading)
      : course.current == null
        ? null
        : normalizeDegrees(course.current);
  headingRef.current = heading;

  const cue = useMemo(() => {
    if (!location || !target) return null;
    return pickTurnCue({
      guidance,
      position: location,
      heading,
      target,
    });
  }, [guidance, heading, location, target]);

  useEffect(() => {
    if (hasPermission || asked) return undefined;
    setAsked(true);
    void requestPermission();
    return undefined;
  }, [asked, hasPermission, requestPermission]);

  useEffect(() => {
    const timer = setTimeout(() => setDevicesReady(true), 2000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hasPermission || !device || !previewReady) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let scanning = false;

    const remember = (next: PotholeHit[]) => {
      const top = next[0];
      if (!top) {
        streak.current = { count: 0, hit: null };
        setHits([]);
        setStatus('scanning');
        return;
      }
      const previous = streak.current.hit;
      const count = previous && samePatch(previous, top) ? streak.current.count + 1 : 1;
      streak.current = { count, hit: top };
      setHits(count >= 2 ? [top] : []);
      if (count >= 2) void persist(top);
    };

    const persist = async (hit: PotholeHit) => {
      const fix = locationRef.current;
      const userId = session?.user.id;
      if (!fix || !userId || saving.current) return;
      if (rideStatus !== 'in_progress') {
        setStatus('not-started');
        return;
      }
      if (fix.accuracy > SAVE_ACCURACY_M) {
        setStatus('weak-gps');
        return;
      }
      if (nearbyPothole(potholesRef.current, fix)) {
        setStatus('duplicate');
        return;
      }
      setStatus('found');
      saving.current = true;
      try {
        const saved = await saveRoadPothole({
          rideId,
          detectedBy: userId,
          latitude: fix.latitude,
          longitude: fix.longitude,
          headingDeg: headingRef.current,
          confidence: hit.confidence,
          frameX: hit.x,
          frameY: hit.y,
          frameWidth: hit.width,
          frameHeight: hit.height,
        });
        if (cancelled) return;
        if (saved === 'duplicate') {
          setStatus('duplicate');
          return;
        }
        onSaved(saved);
        setStatus('saved');
      } catch {
        if (!cancelled) setStatus('paused');
      } finally {
        saving.current = false;
      }
    };

    const tick = async () => {
      if (cancelled || scanning) return;
      scanning = true;
      let path = '';
      try {
        const snapshot = await cameraRef.current?.takeSnapshot({ quality: 20 });
        path = snapshot?.path ?? '';
        if (!snapshot || cancelled) return;
        const encoded = await ReactNativeBlobUtil.fs.readFile(path, 'base64');
        const decoded = decodeJpeg(base64ToBytes(String(encoded)), {
          useTArray: true,
          formatAsRGBA: true,
          maxResolutionInMP: 8,
          tolerantDecoding: true,
        });
        if (!cancelled)
          remember(detectPotholesFromRgba(decoded.data, decoded.width, decoded.height));
      } catch {
        if (!cancelled) setStatus((current) => (current === 'saved' ? current : 'scanning'));
      } finally {
        scanning = false;
        if (path) void ReactNativeBlobUtil.fs.unlink(path).catch(() => undefined);
        if (!cancelled) timer = setTimeout(() => void tick(), SCAN_INTERVAL_MS);
      }
    };

    timer = setTimeout(() => void tick(), 700);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [device, hasPermission, onSaved, previewReady, rideId, rideStatus, session?.user.id]);

  if (!hasPermission) {
    return (
      <View style={styles.message}>
        <Text style={styles.messageTitle}>Camera permission is required to watch the road.</Text>
        <Button
          label={asked ? 'Open settings' : 'Allow camera'}
          variant="secondary"
          size="sm"
          onPress={() => {
            if (asked) void Linking.openSettings();
            else {
              setAsked(true);
              void requestPermission();
            }
          }}
        />
      </View>
    );
  }

  if (!device) {
    return (
      <View style={styles.message}>
        <Text style={styles.messageTitle}>
          {devicesReady ? 'No back camera was found on this phone.' : 'Opening the back camera…'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.stage} collapsable={false}>
      <Camera
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        device={device}
        format={format}
        fps={previewFps(format)}
        zoom={device.neutralZoom}
        resizeMode="cover"
        androidPreviewViewType="texture-view"
        lowLightBoost={device.supportsLowLightBoost}
        isActive
        photo={false}
        video={false}
        audio={false}
        outputOrientation="preview"
        onPreviewStarted={() => {
          // #region agent log
          fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'H2',location:'RoadCameraView.tsx:preview',message:'camera preview started',data:{},timestamp:Date.now()})}).catch(()=>{});
          // #endregion
          setPreviewReady(true);
        }}
        onPreviewStopped={() => setPreviewReady(false)}
        onError={(error) => {
          // #region agent log
          fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'H2',location:'RoadCameraView.tsx:onError',message:'camera error',data:{code:error?.code??'unknown',message:String(error?.message??error).slice(0,180)},timestamp:Date.now()})}).catch(()=>{});
          // #endregion
        }}
      />
      <PotholeOverlay hits={hits} />
      <TurnGuideOverlay cue={cue} loading={guidance == null && Boolean(target)} />
      <Text style={styles.status}>{statusLabel(status)}</Text>
    </View>
  );
}

function statusLabel(status: ScanStatus): string {
  switch (status) {
    case 'found':
      return 'Pothole outlined on the road';
    case 'saved':
      return 'Pothole location saved';
    case 'duplicate':
      return 'That spot is already saved';
    case 'weak-gps':
      return 'Waiting for a clearer GPS fix';
    case 'not-started':
      return 'Start the ride to save pothole locations';
    case 'paused':
      return 'Could not save that pothole. Still watching the road.';
    default:
      return 'Watching the road for a dark patch';
  }
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    backgroundColor: '#101614',
  },
  message: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface.backgroundElevated,
  },
  messageTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  status: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: 'rgba(18, 28, 24, 0.78)',
    color: colors.text.inverse,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    textAlign: 'center',
  },
});
