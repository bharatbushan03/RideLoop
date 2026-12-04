import { forwardRef, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Camera, Map, type CameraRef, type MapProps } from '@maplibre/maplibre-react-native';

import { colors } from '@/constants/colors';
import { typography } from '@/constants/typography';
import { env } from '@/lib/env';
import { performanceEvent, performanceNow } from '@/lib/performance';
import { azureRasterStyle } from '@/services/maps/azure-maps';

type MapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

type BaseMapProps = Pick<
  MapProps,
  | 'accessibilityLabel'
  | 'androidView'
  | 'dragPan'
  | 'onPress'
  | 'style'
  | 'touchPitch'
  | 'touchRotate'
  | 'touchZoom'
> & {
  initialRegion: MapRegion;
  children?: ReactNode;
  onMapReady?: () => void;
};

export function azureMapConfigured(): boolean {
  return env.apiUrl.trim().length > 0;
}

function azureMapStyle() {
  return azureRasterStyle({
    apiUrl: env.apiUrl,
    style: env.azureMapsStyle.startsWith('your-') ? 'road' : env.azureMapsStyle,
  });
}

export const BaseMap = forwardRef<CameraRef, BaseMapProps>(function BaseMapComponent(
  { children, initialRegion, onMapReady, style, ...props },
  ref,
) {
  const [mapError, setMapError] = useState<string | null>(null);
  const mapStartedAt = useRef(performanceNow());
  const mapReady = useRef(false);

  useEffect(() => {
    performanceEvent('map.init', { provider: 'maplibre' });
    return () => performanceEvent('map.unmount', { provider: 'maplibre' });
  }, []);

  const markMapReady = () => {
    if (mapReady.current) return;
    mapReady.current = true;
    performanceEvent('map.ready', {
      provider: 'maplibre',
      durationMs: Number((performanceNow() - mapStartedAt.current).toFixed(1)),
    });
    setMapError(null);
    onMapReady?.();
  };

  if (!azureMapConfigured()) {
    return (
      <View style={[style, styles.unavailable]}>
        <Text style={styles.unavailableTitle}>Map preview unavailable</Text>
        <Text style={styles.unavailableText}>
          Set API_URL so the app can load maps through the API.
        </Text>
      </View>
    );
  }

  const zoom = Math.max(2, Math.min(19, Math.log2(360 / initialRegion.latitudeDelta)));

  return (
    <View style={style}>
      <Map
        {...props}
        style={StyleSheet.absoluteFill}
        mapStyle={azureMapStyle()}
        // Hide the MapLibre logo while keeping provider attribution visible.
        attribution
        logo={false}
        onDidFinishLoadingMap={markMapReady}
        onDidFinishLoadingStyle={markMapReady}
        onDidFailLoadingMap={() => {
          performanceEvent('map.error', { provider: 'maplibre' });
          setMapError(
            'Map tiles could not load. Check that the API is running.',
          );
        }}
      >
        <Camera
          ref={ref}
          initialViewState={{
            center: [initialRegion.longitude, initialRegion.latitude],
            zoom,
          }}
        />
        {children}
      </Map>
      {mapError ? (
        <View pointerEvents="none" style={styles.errorOverlay}>
          <Text style={styles.errorText}>{mapError}</Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  unavailable: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: colors.brand.primarySoft,
  },
  unavailableTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    textAlign: 'center',
  },
  unavailableText: {
    marginTop: 4,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    textAlign: 'center',
  },
  errorOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(127, 29, 29, 0.92)',
  },
  errorText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: '#FFFFFF',
    textAlign: 'center',
  },
});
