import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, {
  Marker,
  type MapPressEvent,
  type Region,
  type UserLocationChangeEvent,
} from 'react-native-maps';

import { BaseMap, nativeMapAvailable } from '@/components/location/BaseMap';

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

const DEFAULT_REGION: Region = {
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
  const mapRef = useRef<MapView>(null);

  // Determine which point is editable and set initial active point
  const isStartFixed = fixedEndpoint === 'start';
  const isDestinationFixed = fixedEndpoint === 'destination';
  const initialActivePoint = isStartFixed ? 'destination' : isDestinationFixed ? 'start' : 'start';

  const [activePoint, setActivePoint] = useState<'start' | 'destination'>(initialActivePoint);
  const [isResolving, setIsResolving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationEnabled, setLocationEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasNativeMap = nativeMapAvailable();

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
    mapRef.current?.animateToRegion({
      latitude,
      longitude,
      latitudeDelta: 0.02,
      longitudeDelta: 0.02,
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

  const handleMapPress = ({ nativeEvent }: MapPressEvent) => {
    void selectCoordinate(nativeEvent.coordinate.latitude, nativeEvent.coordinate.longitude);
  };

  const handleUserLocationChange = ({ nativeEvent }: UserLocationChangeEvent) => {
    if (!isLocating || !nativeEvent.coordinate) {
      return;
    }

    setIsLocating(false);
    void selectCoordinate(nativeEvent.coordinate.latitude, nativeEvent.coordinate.longitude);
  };

  const handleUseCurrentLocation = async () => {
    setError(null);
    if (!hasNativeMap) {
      setError('Interactive Android maps require GOOGLE_MAPS_API_KEY in the build configuration.');
      return;
    }

    if (Platform.OS === 'android') {
      const permission = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION!,
        {
          title: 'Use your location',
          message: 'RIDELOOP uses your location to set the trip point on the map.',
          buttonPositive: 'Allow',
        },
      );
      if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
        setError('Location permission is required to use your current location.');
        return;
      }
    }

    setLocationEnabled(true);
    setIsLocating(true);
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
        disabled={isLocating || !hasNativeMap}
        accessibilityRole="button"
        accessibilityLabel="Use my current location"
        style={styles.locationButton}
      >
        <Text style={styles.locationButtonText}>
          {isLocating
            ? 'Finding your location...'
            : hasNativeMap
              ? 'Use my current location'
              : 'Android map key required'}
        </Text>
      </Pressable>
      <View style={styles.mapContainer}>
        <BaseMap
          ref={mapRef}
          style={styles.map}
          initialRegion={region}
          onPress={handleMapPress}
          showsUserLocation={locationEnabled && hasNativeMap}
          showsMyLocationButton={locationEnabled && hasNativeMap}
          onUserLocationChange={handleUserLocationChange}
        >
          {start ? (
            <Marker
              coordinate={{ latitude: start.latitude, longitude: start.longitude }}
              title="Start"
              pinColor={colors.brand.primary}
            />
          ) : null}
          {destination ? (
            <Marker
              coordinate={{ latitude: destination.latitude, longitude: destination.longitude }}
              title="Destination"
              pinColor={colors.state.error}
            />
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
