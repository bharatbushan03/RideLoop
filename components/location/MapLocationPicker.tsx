import MapView, {
  PROVIDER_GOOGLE,
  type MapPressEvent,
  type Region,
  type UserLocationChangeEvent,
} from 'react-native-maps';
import {
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRef, useState } from 'react';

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
}: MapLocationPickerProps) {
  const mapRef = useRef<MapView>(null);
  const [activePoint, setActivePoint] = useState<'start' | 'destination'>('start');
  const [isResolving, setIsResolving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationEnabled, setLocationEnabled] = useState(false);
  const [selectedCoordinate, setSelectedCoordinate] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const region = start
    ? { ...DEFAULT_REGION, latitude: start.latitude, longitude: start.longitude }
    : DEFAULT_REGION;

  const selectCoordinate = async (latitude: number, longitude: number) => {
    setSelectedCoordinate({ latitude, longitude });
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
    if (Platform.OS === 'android') {
      const permission = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION!,
        {
          title: 'Use your location',
          message: 'RideLoop uses your location to set the trip point on the map.',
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
          onPress={() => setActivePoint('start')}
          accessibilityRole="button"
          accessibilityState={{ selected: activePoint === 'start' }}
          style={[styles.pointButton, activePoint === 'start' && styles.pointButtonActive]}
        >
          <Text style={[styles.pointText, activePoint === 'start' && styles.pointTextActive]}>
            A · {start?.label ?? 'Start'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActivePoint('destination')}
          accessibilityRole="button"
          accessibilityState={{ selected: activePoint === 'destination' }}
          style={[styles.pointButton, activePoint === 'destination' && styles.pointButtonActive]}
        >
          <Text style={[styles.pointText, activePoint === 'destination' && styles.pointTextActive]}>
            B · {destination?.label ?? 'Destination'}
          </Text>
        </Pressable>
      </View>
      <Pressable
        onPress={() => void handleUseCurrentLocation()}
        disabled={isLocating}
        accessibilityRole="button"
        accessibilityLabel="Use my current location"
        style={styles.locationButton}
      >
        <Text style={styles.locationButtonText}>
          {isLocating ? 'Finding your location...' : 'Use my current location'}
        </Text>
      </Pressable>
      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          provider={PROVIDER_GOOGLE}
          style={styles.map}
          initialRegion={region}
          onPress={handleMapPress}
          showsUserLocation={locationEnabled}
          showsMyLocationButton={locationEnabled}
          onUserLocationChange={handleUserLocationChange}
        />
        {selectedCoordinate ? (
          <View pointerEvents="none" style={styles.pinOverlay}>
            <View style={styles.pinHead} />
            <View style={styles.pinStem} />
          </View>
        ) : null}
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
  map: { ...StyleSheet.absoluteFillObject },
  pinOverlay: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    alignItems: 'center',
    transform: [{ translateX: -10 }, { translateY: -24 }],
  },
  pinHead: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.state.error,
    borderWidth: 3,
    borderColor: colors.text.inverse,
    elevation: 4,
  },
  pinStem: {
    width: 3,
    height: 14,
    marginTop: -2,
    backgroundColor: colors.state.error,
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
