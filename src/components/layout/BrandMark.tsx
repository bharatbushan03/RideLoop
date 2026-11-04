import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { typography } from '@/constants/typography';

type BrandMarkProps = {
  size?: number;
};

export function BrandMark({ size = 40 }: BrandMarkProps) {
  return (
    <View
      style={[
        styles.mark,
        { width: size, height: size, borderRadius: Math.round(size * 0.32) },
      ]}
    >
      <Text
        style={[
          styles.letter,
          { fontSize: Math.round(size * 0.46), lineHeight: Math.round(size * 0.52) },
        ]}
      >
        G
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    backgroundColor: colors.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    color: colors.brand.accentSoft,
    fontFamily: typography.fontFamily.display,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
