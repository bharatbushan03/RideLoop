import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type StarRatingProps = {
  /** 0–5. 0 renders as all-empty stars (usable as "not yet rated"). */
  value: number;
  onChange?: (value: number) => void;
  /** Font size of each star glyph. */
  size?: number;
  /** When true (or when onChange is omitted) the stars are display-only. */
  readonly?: boolean;
};

/**
 * Five-star display/interaction row. Interactive stars are used by the rating
 * flow; the readonly variant renders summaries (e.g. recent rating comments).
 */
export function StarRating({ value, onChange, size = 24, readonly = false }: StarRatingProps) {
  const displayOnly = readonly || !onChange;

  return (
    <View
      style={styles.row}
      accessibilityRole={displayOnly ? 'text' : 'adjustable'}
      accessibilityLabel={`${value} out of 5 stars`}
      accessibilityValue={{ min: 0, max: 5, now: value }}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = value >= star;
        return (
          <Pressable
            key={star}
            disabled={displayOnly}
            onPress={() => onChange?.(star)}
            hitSlop={8}
            style={styles.star}
            accessibilityRole={displayOnly ? undefined : 'button'}
            accessibilityLabel={`${star} star${star === 1 ? '' : 's'}`}
          >
            <Text style={[styles.glyph, { fontSize: size }, filled ? styles.filled : styles.empty]}>
              {filled ? '★' : '☆'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  star: {
    padding: 2,
  },
  glyph: {
    fontFamily: typography.fontFamily.sans,
  },
  filled: {
    color: colors.tertiary.DEFAULT,
  },
  empty: {
    color: colors.surface.borderStrong,
  },
});
