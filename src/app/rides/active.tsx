import { useNavigation } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { LocationManager } from '@maplibre/maplibre-react-native';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Figure } from '@/components/ui/Figure';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { Screen } from '@/components/layout/Screen';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useActiveRide } from '@/hooks/use-active-ride';
import { useCompleteRide } from '@/hooks/use-rides';
import type { RootStackParamList } from '@/navigation';
import { confirmRidePickup, publishDriverLocation } from '@/services/ride-live';
import type { RidePickupPoint } from '@/types/live-ride';
import { distanceParts, haversineDistanceMeters } from '@/utils/route';
import { TranslatorCard } from '@/features/translator/TranslatorCard';
import { LiveNavigationStage } from '@/features/navigation/LiveNavigationStage';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

type Props = NativeStackScreenProps<RootStackParamList, 'ActiveRide'>;

function PickupCountdown({ iso }: { iso: string }) {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  if (seconds <= 0) {
    return <Text style={styles.countdown}>Pickup time reached</Text>;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return (
      <Text style={styles.countdown}>
        Pickup in <Figure>{minutes}</Figure> min
      </Text>
    );
  }
  const hours = Math.floor(minutes / 60);
  return (
    <Text style={styles.countdown}>
      Pickup in <Figure>{hours}</Figure> h <Figure>{minutes % 60}</Figure> min
    </Text>
  );
}

function nextPickup(points: RidePickupPoint[]) {
  return points.find(
    (point) => !['picked_up', 'cancelled', 'skipped'].includes(point.pickup_status),
  );
}

export default function ActiveRideScreen({ route }: Props) {
  const navigation = useNavigation();
  const rideId = route.params.rideId;
  const { data: snapshot, isLoading, error, refetch, connected } = useActiveRide(rideId);
  const complete = useCompleteRide();
  const [permissionState, setPermissionState] = useState<'checking' | 'granted' | 'denied'>(
    'checking',
  );
  const [driverPosition, setDriverPosition] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
    speed: number | null;
    heading: number | null;
    timestamp: number;
  } | null>(null);
  const sequenceRef = useRef(Date.now());
  const lastSentRef = useRef<{ timestamp: number; latitude: number; longitude: number } | null>(
    null,
  );
  const rideRole = snapshot?.role;
  const rideStatus = snapshot?.ride.status;
  const openedAt = useRef(Date.now());
  const loggedGate = useRef(false);
  if (!loggedGate.current) {
    loggedGate.current = true;
    // #region agent log
    fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'A',location:'active.tsx:first-render',message:'active ride first render',data:{hasSnapshot:snapshot!=null,isLoading,elapsedMs:Date.now()-openedAt.current},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
  }

  useEffect(() => {
    setDriverPosition(null);
    lastSentRef.current = null;
    if (rideRole !== 'driver' || rideStatus !== 'in_progress') {
      setPermissionState('granted');
      return undefined;
    }

    let mounted = true;
    let listenerAdded = false;
    const listener = (position: {
      coords: {
        latitude: number;
        longitude: number;
        accuracy: number;
        speed: number | null;
        heading: number | null;
      };
      timestamp: number;
    }) => {
      const next = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        speed: position.coords.speed,
        heading: position.coords.heading,
        timestamp: position.timestamp,
      };
      setDriverPosition(next);
      const previous = lastSentRef.current;
      const elapsed = previous ? position.timestamp - previous.timestamp : Number.POSITIVE_INFINITY;
      const moved = previous ? haversineDistanceMeters(previous, next) : Number.POSITIVE_INFINITY;
      if (elapsed < 2500 && moved < 20) return;
      lastSentRef.current = {
        timestamp: position.timestamp,
        latitude: next.latitude,
        longitude: next.longitude,
      };
      sequenceRef.current += 1;
      void publishDriverLocation(rideId, {
        latitude: next.latitude,
        longitude: next.longitude,
        accuracyM: next.accuracy,
        speedMps: next.speed,
        headingDeg: next.heading,
        recordedAt: new Date(position.timestamp).toISOString(),
        sequenceNo: sequenceRef.current,
      }).catch(() => undefined);
    };

    void LocationManager.requestPermissions().then((granted) => {
      if (!mounted) return;
      if (!granted) {
        setPermissionState('denied');
        return;
      }
      setPermissionState('granted');
      LocationManager.setMinDisplacement(8);
      LocationManager.addListener(listener);
      listenerAdded = true;
    });

    return () => {
      mounted = false;
      if (listenerAdded) LocationManager.removeListener(listener);
    };
  }, [rideId, rideRole, rideStatus]);

  const sharedLocation = snapshot?.liveLocation
    ? {
        latitude: snapshot.liveLocation.latitude,
        longitude: snapshot.liveLocation.longitude,
        accuracy: snapshot.liveLocation.accuracy_m,
        speed: snapshot.liveLocation.speed_mps,
        heading: snapshot.liveLocation.heading_deg,
        recordedAt: snapshot.liveLocation.recorded_at,
      }
    : null;
  const localDriverLocation = driverPosition
    ? {
        latitude: driverPosition.latitude,
        longitude: driverPosition.longitude,
        accuracy: driverPosition.accuracy,
        speed: driverPosition.speed,
        heading: driverPosition.heading,
        recordedAt: new Date(driverPosition.timestamp).toISOString(),
      }
    : null;
  const currentLocation =
    rideRole === 'driver'
      ? (localDriverLocation ?? sharedLocation)
      : (sharedLocation ?? localDriverLocation);

  const pickup = snapshot ? nextPickup(snapshot.pickupPoints) : undefined;
  const target = pickup
    ? { latitude: pickup.pickup_lat, longitude: pickup.pickup_lng, label: pickup.pickup_label }
    : snapshot
      ? {
          latitude: snapshot.ride.end_lat,
          longitude: snapshot.ride.end_lng,
          label: snapshot.ride.end_label,
        }
      : null;
  const plannedOrigin = snapshot
    ? { latitude: snapshot.ride.start_lat, longitude: snapshot.ride.start_lng }
    : null;
  const mapCenter = currentLocation ?? plannedOrigin ?? target;
  const stale = currentLocation
    ? Date.now() - new Date(currentLocation.recordedAt).getTime() > 60_000
    : true;
  const remaining =
    currentLocation && target ? haversineDistanceMeters(currentLocation, target) : null;
  const remainingDistance = remaining != null ? distanceParts(remaining) : null;
  const etaMinutes =
    currentLocation && currentLocation.speed && currentLocation.speed > 1 && remaining != null
      ? Math.max(1, Math.round(remaining / currentLocation.speed / 60))
      : null;

  const openExternalNavigation = () => {
    if (!target) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${target.latitude},${target.longitude}&travelmode=driving`;
    void Linking.openURL(url);
  };

  const confirmPickup = async (point: RidePickupPoint) => {
    try {
      await confirmRidePickup(point.id);
      await refetch();
    } catch (pickupError) {
      Alert.alert(
        'Pickup not confirmed',
        pickupError instanceof Error ? pickupError.message : 'Try again.',
      );
    }
  };

  const endRide = () => {
    Alert.alert('End this ride?', 'This stops live location sharing for all participants.', [
      { text: 'Keep riding', style: 'cancel' },
      {
        text: 'End ride',
        style: 'destructive',
        onPress: () =>
          complete.mutate(rideId, {
            onSuccess: () => navigation.goBack(),
            onError: (completeError) =>
              Alert.alert(
                'Could not end ride',
                completeError instanceof Error ? completeError.message : 'Try again.',
              ),
          }),
      },
    ]);
  };

  if (!snapshot) {
    if (isLoading) return <LoadingState fullScreen message="Opening live ride…" />;
    return (
      <Screen>
        <ErrorState
          message={error instanceof Error ? error.message : 'Live ride unavailable.'}
          onRetry={() => void refetch()}
        />
      </Screen>
    );
  }

  const routeSpanLat = plannedOrigin && target ? Math.abs(plannedOrigin.latitude - target.latitude) : 0.02;
  const routeSpanLng = plannedOrigin && target ? Math.abs(plannedOrigin.longitude - target.longitude) : 0.02;
  const initialRegion = {
    latitude: mapCenter?.latitude ?? snapshot.ride.start_lat,
    longitude: mapCenter?.longitude ?? snapshot.ride.start_lng,
    latitudeDelta: Math.max(routeSpanLat * 1.8, 0.02),
    longitudeDelta: Math.max(routeSpanLng * 1.8, 0.02),
  };

  return (
    <Screen scroll performanceName="active-ride" contentStyle={styles.content}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>
            {snapshot.role === 'driver' ? 'Live navigation' : 'Active ride'}
          </Text>
          <Text style={styles.subtitle}>
            {snapshot.ride.start_label} → {snapshot.ride.end_label}
          </Text>
        </View>
        <Badge
          label={snapshot.ride.status === 'in_progress' ? 'In progress' : snapshot.ride.status}
          tone={snapshot.ride.status === 'in_progress' ? 'success' : 'neutral'}
        />
      </View>

      <View style={styles.indicatorRow} accessibilityLiveRegion="polite">
        <Text style={styles.indicator}>{connected ? '● Live connection' : '○ Reconnecting…'}</Text>
        <Text style={styles.indicator}>
          {stale ? 'Location stale' : `GPS ±${Math.round(currentLocation?.accuracy ?? 0)} m`}
        </Text>
      </View>

      {snapshot.role === 'driver' && permissionState === 'denied' ? (
        <Card>
          <Text style={styles.warningTitle}>
            Location permission is required for live pickup arrival.
          </Text>
          <Text style={styles.warningText}>
            Open system settings, allow location while using GreenCommute, then reopen this ride.
          </Text>
          <Button
            label="Open settings"
            variant="secondary"
            size="sm"
            onPress={() => void Linking.openSettings()}
          />
        </Card>
      ) : null}

      <LiveNavigationStage
        rideId={rideId}
        role={snapshot.role}
        rideStatus={snapshot.ride.status}
        currentLocation={currentLocation}
        plannedOrigin={plannedOrigin}
        target={target}
        stopMarker={pickup ? 'P' : 'B'}
        initialRegion={initialRegion}
      />

      <Card title={pickup ? 'Next pickup' : 'Destination'}>
        <Text style={styles.stopLabel}>{target?.label ?? 'Waiting for a valid location'}</Text>
        {pickup ? <PickupCountdown iso={pickup.scheduled_pickup_at} /> : null}
        {remainingDistance ? (
          <Text style={styles.eta}>
            <Figure>{remainingDistance.value}</Figure> {remainingDistance.unit} remaining
            {etaMinutes ? (
              <>
                {' · ~'}
                <Figure>{etaMinutes}</Figure> min
              </>
            ) : null}
          </Text>
        ) : null}
        <Text style={styles.helper}>
          {snapshot.role === 'driver'
            ? 'The map follows live GPS. Turn on Camera only when you want the road preview; Accelerometer stays on without it.'
            : 'The map shows the live position. Potholes saved by the driver appear on this map.'}
        </Text>
        {snapshot.role === 'driver' ? (
          <Button
            label="Open in maps app"
            variant="secondary"
            size="sm"
            onPress={openExternalNavigation}
          />
        ) : null}
      </Card>

      <Card title="Pickup status">
        {snapshot.pickupPoints.length === 0 ? (
          <Text style={styles.helper}>No accepted pickup points are available yet.</Text>
        ) : null}
        {snapshot.pickupPoints.map((point) => (
          <View key={point.id} style={styles.pickupRow}>
            <View style={styles.pickupInfo}>
              <Text style={styles.pickupLabel}>{point.pickup_label}</Text>
              <Text style={styles.pickupStatus}>{point.pickup_status.replace('_', ' ')}</Text>
            </View>
            {['active', 'in_progress'].includes(snapshot.ride.status) &&
            (!['picked_up', 'cancelled', 'skipped'].includes(point.pickup_status) ||
              (snapshot.role === 'driver' &&
                point.pickup_status === 'picked_up' &&
                point.confirmed_by !== snapshot.ride.driver_id)) ? (
              <Button
                label="Confirm pickup"
                variant="success"
                size="sm"
                onPress={() => void confirmPickup(point)}
              />
            ) : null}
          </View>
        ))}
      </Card>

      <TranslatorCard snapshot={snapshot} connected={connected} />

      {snapshot.role === 'driver' && snapshot.ride.status === 'in_progress' ? (
        <Button
          label="End ride"
          variant="danger"
          fullWidth
          loading={complete.isPending}
          onPress={endRide}
        />
      ) : null}
      <Button
        label="Back to ride details"
        variant="ghost"
        fullWidth
        onPress={() => navigation.goBack()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  headerText: { flex: 1, gap: spacing.xs },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  indicatorRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  indicator: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  stopLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  countdown: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  eta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  helper: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
    color: colors.text.tertiary,
  },
  warningTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
  warningText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  pickupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
  },
  pickupInfo: { flex: 1, gap: spacing.xxs },
  pickupLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  pickupStatus: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    textTransform: 'capitalize',
  },
});
