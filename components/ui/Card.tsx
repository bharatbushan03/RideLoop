import { type ReactNode } from 'react';
import { StyleSheet, Text, View, StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type CardProps = {
  title?: string;
  subtitle?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  elevation?: number;
};

export function Card({
  title,
  subtitle,
  children,
  style,
  padded = true,
  elevation: elev = 2,
}: CardProps) {
  return (
    <View style={[styles.card, padded && styles.padded, { elevation: elev }, style]}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={2} ellipsizeMode="tail">
          {subtitle}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    elevation: 1,
  },
  padded: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.lg,
    color: colors.text.primary,
    letterSpacing: typography.letterSpacing.tight,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
});
