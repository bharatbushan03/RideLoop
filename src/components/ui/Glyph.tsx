import { StyleSheet, View } from 'react-native';

type GlyphProps = {
  color: string;
  size?: number;
};

export function HomeGlyph({ color, size = 20 }: GlyphProps) {
  const roof = size * 0.42;
  return (
    <View style={{ width: size, height: size * 0.9, alignItems: 'center' }}>
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: roof,
          borderRightWidth: roof,
          borderBottomWidth: roof * 0.72,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
          borderBottomColor: color,
        }}
      />
      <View
        style={{
          marginTop: -1,
          width: size * 0.56,
          height: size * 0.42,
          borderWidth: 1.6,
          borderTopWidth: 0,
          borderColor: color,
        }}
      />
    </View>
  );
}

export function SearchGlyph({ color, size = 20 }: GlyphProps) {
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          width: size * 0.62,
          height: size * 0.62,
          borderRadius: size,
          borderWidth: 1.8,
          borderColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: size * 0.08,
          bottom: size * 0.1,
          width: size * 0.38,
          height: 1.8,
          borderRadius: 1,
          backgroundColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}

export function PlusGlyph({ color, size = 20 }: GlyphProps) {
  const arm = size * 0.42;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        borderWidth: 1.6,
        borderColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={[styles.plusH, { width: arm, backgroundColor: color }]} />
      <View style={[styles.plusV, { height: arm, backgroundColor: color }]} />
    </View>
  );
}

export function ListGlyph({ color, size = 20 }: GlyphProps) {
  return (
    <View style={{ width: size * 0.85, height: size * 0.7, justifyContent: 'space-between' }}>
      {[1, 0.72, 1].map((width, index) => (
        <View
          key={index}
          style={{
            height: 1.8,
            width: size * 0.85 * width,
            borderRadius: 1,
            backgroundColor: color,
          }}
        />
      ))}
    </View>
  );
}

export function LogoutGlyph({ color, size = 20 }: GlyphProps) {
  return (
    <View style={{ width: size, height: size, justifyContent: 'center' }}>
      <View
        style={{
          width: size * 0.52,
          height: size * 0.7,
          borderWidth: 1.6,
          borderRightWidth: 0,
          borderColor: color,
          borderRadius: 2,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: size * 0.34,
          width: size * 0.42,
          height: 1.6,
          borderRadius: 1,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: 0,
          width: 0,
          height: 0,
          borderTopWidth: 4,
          borderBottomWidth: 4,
          borderLeftWidth: 5,
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
          borderLeftColor: color,
        }}
      />
    </View>
  );
}

export function PersonGlyph({ color, size = 20 }: GlyphProps) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      <View
        style={{
          width: size * 0.36,
          height: size * 0.36,
          borderRadius: size,
          borderWidth: 1.6,
          borderColor: color,
        }}
      />
      <View
        style={{
          marginTop: 2,
          width: size * 0.72,
          height: size * 0.34,
          borderTopLeftRadius: size,
          borderTopRightRadius: size,
          borderWidth: 1.6,
          borderBottomWidth: 0,
          borderColor: color,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  plusH: {
    position: 'absolute',
    height: 1.6,
    borderRadius: 1,
  },
  plusV: {
    position: 'absolute',
    width: 1.6,
    borderRadius: 1,
  },
});
