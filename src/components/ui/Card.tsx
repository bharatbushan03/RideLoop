import { type ReactNode } from 'react';
import { StyleSheet, Text, View, StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type CardProps = {
  title?: string;
  subtitle?: string;
  headerAction?: ReactNode;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  elevation?: number;
  variant?: 'default' | 'elevated' | 'bordered';
};

export function Card({
  title,
  subtitle,
  headerAction,
  children,
  style,
  padded = true,
  elevation: elev = 2,
  variant = 'default',
}: CardProps) {
  return (
    <View
      style={[styles.card, styles[variant], padded && styles.padded, { elevation: elev }, style]}
    >
      {title && headerAction ? (
        <View style={styles.titleRow}>
          <Text style={[styles.title, styles.titleInRow]}>{title}</Text>
          <View style={styles.headerAction}>{headerAction}</View>
        </View>
      ) : title ? (
        <Text style={styles.title}>{title}</Text>
      ) : null}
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
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  default: {
    backgroundColor: colors.surface.card,
    borderColor: colors.surface.border,
  },
  elevated: {
    backgroundColor: colors.surface.backgroundElevated,
    borderColor: colors.surface.borderStrong,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  bordered: {
    backgroundColor: colors.surface.background,
    borderColor: colors.brand.primary,
    borderWidth: 1.5,
  },
  padded: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.lg,
    color: colors.text.primary,
    letterSpacing: typography.letterSpacing.tight,
    marginBottom: spacing.xs,
  },
  titleInRow: {
    flex: 1,
    marginBottom: 0,
  },
  headerAction: {
    flexShrink: 0,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
});
