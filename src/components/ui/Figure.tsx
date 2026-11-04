import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { typography } from '@/constants/typography';

type FigureProps = {
  children: string | number;
  /** Headline figures such as rating, CO₂e, and points. Inline figures sit inside a sentence. */
  size?: 'hero' | 'inline';
  style?: StyleProp<TextStyle>;
};

/** Larger digits for a live value. Nest it in a Text so the surrounding words keep their size. */
export function Figure({ children, size = 'inline', style }: FigureProps) {
  return <Text style={[size === 'hero' ? styles.hero : styles.inline, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  hero: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    lineHeight: 34,
  },
  inline: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.xl,
    lineHeight: 26,
  },
});
