import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  LocationManager,
  Marker,
  UserLocation,
  type CameraRef,
  type PressEvent,
} from '@maplibre/maplibre-react-native';
import type { NativeSyntheticEvent } from 'react-native';

import { azureMapConfigured, BaseMap } from '@/components/location/BaseMap';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { mapsService } from '@/services/maps';
import type { SelectedLocation } from '@/types/location';

type MapLocationPickerProps = {
  start: SelectedLocation | null;
  destination: SelectedLocation | null;
  onStartChange: (location: SelectedLocation) => void;
  onDestinationChange: (location: SelectedLocation) => void;
  onClose: () => void;
  /** If 'start', the organization hub is fixed and cannot be changed */
  fixedEndpoint?: 'start' | 'destination' | null;
};

const DEFAULT_REGION = {
  latitude: 34.0837,
  longitude: 74.7973,
  latitudeDelta: 0.16,
  longitudeDelta: 0.16,
};

export function MapLocationPicker({
  start,
  destination,
  onStartChange,
  onDestinationChange,
  onClose,
  fixedEndpoint,
}: MapLocationPickerProps) {
  const cameraRef = useRef<CameraRef>(null);

  // Determine which point is editable and set initial active point
  const isStartFixed = fixedEndpoint === 'start';
  const isDestinationFixed = fixedEndpoint === 'destination';
  const initialActivePoint = isStartFixed ? 'destination' : isDestinationFixed ? 'start' : 'start';

  const [activePoint, setActivePoint] = useState<'start' | 'destination'>(initialActivePoint);
  const [isResolving, setIsResolving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationEnabled, setLocationEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasLiveMap = azureMapConfigured();

  const region = start
    ? { ...DEFAULT_REGION, latitude: start.latitude, longitude: start.longitude }
    : destination
      ? { ...DEFAULT_REGION, latitude: destination.latitude, longitude: destination.longitude }
      : DEFAULT_REGION;

  // Update active point when fixedEndpoint changes
  useEffect(() => {
    if (isStartFixed) {
      setActivePoint('destination');
    } else if (isDestinationFixed) {
      setActivePoint('start');
    }
  }, [fixedEndpoint]);

  const selectCoordinate = async (latitude: number, longitude: number) => {
    cameraRef.current?.easeTo({
      center: [longitude, latitude],
      zoom: 14,
      duration: 500,
    });
    setIsResolving(true);
    setError(null);
    try {
      const location = await mapsService.reverseGeocode(latitude, longitude);
      if (activePoint === 'start') {
        onStartChange(location);
      } else {
        onDestinationChange(location);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not identify that map location.');
    } finally {
      setIsResolving(false);
    }
  };

  const handleMapPress = (event: NativeSyntheticEvent<PressEvent>) => {
    const [longitude, latitude] = event.nativeEvent.lngLat;
    void selectCoordinate(latitude, longitude);
  };

  const handleUseCurrentLocation = async () => {
    setError(null);
    if (!hasLiveMap) {
      setError('Configure AZURE_MAPS_SUBSCRIPTION_KEY to use the map.');
      return;
    }

    setIsLocating(true);
    try {
      const permissionGranted = await LocationManager.requestPermissions();
      if (!permissionGranted) {
        setError('Location permission is required to use your current location.');
        return;
      }

      const position = await LocationManager.getCurrentPosition();
      if (!position) {
        setError('Could not get your current location.');
        return;
      }

      setLocationEnabled(true);
      await selectCoordinate(position.coords.latitude, position.coords.longitude);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not get your current location.');
    } finally {
      setIsLocating(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.title}>Tap the map to choose</Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close map">
          <Text style={styles.close}>Done</Text>
        </Pressable>
      </View>
      <View style={styles.pointRow}>
        <Pressable
          onPress={() => !isStartFixed && setActivePoint('start')}
          accessibilityRole="button"
          accessibilityState={{ selected: activePoint === 'start', disabled: isStartFixed }}
          style={[
            styles.pointButton,
            activePoint === 'start' && styles.pointButtonActive,
            isStartFixed && styles.pointButtonDisabled,
          ]}
          disabled={isStartFixed}
        >
          <Text style={[styles.pointText, activePoint === 'start' && styles.pointTextActive]}>
            A · {start?.label ?? 'Start'}
            {isStartFixed && ' (Fixed)'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => !isDestinationFixed && setActivePoint('destination')}
          accessibilityRole="button"
          accessibilityState={{
            selected: activePoint === 'destination',
            disabled: isDestinationFixed,
          }}
          style={[
            styles.pointButton,
            activePoint === 'destination' && styles.pointButtonActive,
            isDestinationFixed && styles.pointButtonDisabled,
          ]}
          disabled={isDestinationFixed}
        >
          <Text style={[styles.pointText, activePoint === 'destination' && styles.pointTextActive]}>
            B · {destination?.label ?? 'Destination'}
            {isDestinationFixed && ' (Fixed)'}
          </Text>
        </Pressable>
      </View>
      <Pressable
        onPress={() => void handleUseCurrentLocation()}
        disabled={isLocating || !hasLiveMap}
        accessibilityRole="button"
        accessibilityLabel="Use my current location"
        style={styles.locationButton}
      >
        <Text style={styles.locationButtonText}>
          {isLocating
            ? 'Finding your location...'
            : hasLiveMap
              ? 'Use my current location'
              : 'Azure Maps key required'}
        </Text>
      </Pressable>
      <View style={styles.mapContainer}>
        <BaseMap
          ref={cameraRef}
          style={styles.map}
          initialRegion={region}
          onPress={handleMapPress}
        >
          {locationEnabled ? <UserLocation /> : null}
          {start ? (
            <Marker
              lngLat={[start.longitude, start.latitude]}
              id="start-marker"
              anchor="center"
            >
              <View style={[styles.marker, styles.startMarker]}>
                <Text style={styles.markerText}>A</Text>
              </View>
            </Marker>
          ) : null}
          {destination ? (
            <Marker
              lngLat={[destination.longitude, destination.latitude]}
              id="destination-marker"
              anchor="center"
            >
              <View style={[styles.marker, styles.destinationMarker]}>
                <Text style={styles.markerText}>B</Text>
              </View>
            </Marker>
          ) : null}
        </BaseMap>
      </View>
      <View style={styles.selectionSummary} accessibilityLiveRegion="polite">
        <Text style={styles.selectionText}>A: {start?.label ?? 'Tap the map to choose start'}</Text>
        <Text style={styles.selectionText}>
          B: {destination?.label ?? 'Tap the map to choose destination'}
        </Text>
      </View>
      {isResolving ? (
        <ActivityIndicator style={styles.loading} color={colors.brand.primary} />
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  close: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  pointRow: { flexDirection: 'row', gap: spacing.xs },
  pointButton: {
    flex: 1,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
  },
  pointButtonActive: {
    borderColor: colors.brand.primary,
    backgroundColor: colors.brand.primarySoft,
  },
  pointButtonDisabled: {
    opacity: 0.6,
    backgroundColor: colors.surface.backgroundElevated,
  },
  pointText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  pointTextActive: { color: colors.brand.primary },
  locationButton: {
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
  },
  locationButtonText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  mapContainer: { height: 280, borderRadius: radius.md, overflow: 'hidden' },
  map: { ...StyleSheet.absoluteFill },
  marker: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.surface.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startMarker: { backgroundColor: colors.brand.primary },
  destinationMarker: { backgroundColor: colors.state.error },
  markerText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: 11,
    color: colors.surface.background,
  },
  selectionSummary: {
    gap: spacing.xxs,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface.backgroundElevated,
    borderWidth: 1,
    borderColor: colors.surface.border,
  },
  selectionText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
  loading: { position: 'absolute', alignSelf: 'center', top: 150 },
  error: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.state.error,
  },
});
