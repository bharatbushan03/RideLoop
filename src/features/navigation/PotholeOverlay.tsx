import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { colors } from '@/constants/colors';
import type { PotholeHit } from '@/services/navigation/pothole-detector';

type PotholeOverlayProps = {
  hits: PotholeHit[];
};

function blobPoints(cx: number, cy: number, rx: number, ry: number, seed: number): string {
  const points: string[] = [];
  const steps = 8;
  for (let step = 0; step < steps; step += 1) {
    const angle = (step / steps) * Math.PI * 2 - Math.PI / 2;
    const wobble = 0.84 + ((seed + step * 3) % 5) * 0.045;
    points.push(`${cx + Math.cos(angle) * rx * wobble},${cy + Math.sin(angle) * ry * wobble}`);
  }
  return points.join(' ');
}

export function PotholeOverlay({ hits }: PotholeOverlayProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  if (hits.length === 0) return null;

  return (
    <View
      pointerEvents="none"
      style={styles.overlay}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width !== size.width || height !== size.height) setSize({ width, height });
      }}
    >
      {size.width > 0 ? (
        <Svg width={size.width} height={size.height}>
          {hits.map((hit) => {
            const cx = (hit.x + hit.width / 2) * size.width;
            const cy = (hit.y + hit.height / 2) * size.height;
            const rx = Math.max(18, (hit.width * size.width) / 2);
            const ry = Math.max(14, (hit.height * size.height) / 2);
            const seed = Math.round((hit.x + hit.y) * 100);
            return (
              <Polygon
                key={`${hit.x.toFixed(3)}-${hit.y.toFixed(3)}`}
                points={blobPoints(cx, cy, rx, ry, seed)}
                fill="rgba(180, 35, 24, 0.38)"
                stroke={colors.state.error}
                strokeWidth={3}
              />
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
  },
});
