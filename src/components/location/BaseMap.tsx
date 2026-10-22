import { forwardRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { PROVIDER_GOOGLE, UrlTile, type MapViewProps } from 'react-native-maps';

import { colors } from '@/constants/colors';
import { typography } from '@/constants/typography';
import { env } from '@/lib/env';

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export function usesOsmTiles(): boolean {
  return true;
}

export function nativeMapAvailable(): boolean {
  return (
    Platform.OS !== 'android' ||
    (env.googleMapsApiKey.length > 0 && !env.googleMapsApiKey.startsWith('your-'))
  );
}

export const BaseMap = forwardRef<MapView, MapViewProps>(function BaseMapComponent(
  { children, style, mapType, ...props },
  ref,
) {
  const osm = usesOsmTiles();

  if (!nativeMapAvailable()) {
    return (
      <View style={style}>
        <View style={[StyleSheet.absoluteFill, styles.unavailable]}>
          <Text style={styles.unavailableTitle}>Map preview unavailable</Text>
          <Text style={styles.unavailableText}>
            Add GOOGLE_MAPS_API_KEY to the Android build to enable interactive maps.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={style}>
      <MapView
        ref={ref}
        {...props}
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        mapType={osm ? 'none' : mapType}
      >
        {osm ? (
          <UrlTile
            urlTemplate={OSM_TILES}
            maximumZ={19}
            flipY={false}
            tileSize={256}
            zIndex={0}
          />
        ) : null}
        {children}
      </MapView>
      {osm ? <Text style={styles.attribution}>© OpenStreetMap</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  attribution: {
    position: 'absolute',
    right: 6,
    bottom: 4,
    fontFamily: typography.fontFamily.sans,
    fontSize: 10,
    color: colors.text.secondary,
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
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
});
