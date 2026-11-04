import { type ReactNode } from 'react';
import { StyleSheet, Text, View, StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/constants/colors';
import { elevation, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type CardProps = {
  title?: string;
  subtitle?: string;
  headerAction?: ReactNode;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  variant?: 'default' | 'elevated' | 'bordered';
};

export function Card({
  title,
  subtitle,
  headerAction,
  children,
  style,
  padded = true,
  variant = 'default',
}: CardProps) {
  return (
    <View style={[styles.card, styles[variant], padded && styles.padded, style]}>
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
    borderColor: colors.outline.light,
    ...elevation.level1,
  },
  default: {
    backgroundColor: colors.surface.card,
    borderColor: colors.outline.light,
  },
  elevated: {
    backgroundColor: colors.surface.backgroundElevated,
    borderColor: colors.outline.light,
    ...elevation.level2,
  },
  bordered: {
    backgroundColor: colors.surface.background,
    borderColor: colors.brand.primary,
    borderWidth: 1.5,
  },
  padded: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    ...typography.headline.sm,
    fontWeight: '700',
    color: colors.text.primary,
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
    ...typography.caption,
    color: colors.text.secondary,
  },
});
