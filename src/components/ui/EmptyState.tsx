import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { Button } from '@/components/ui/Button';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type EmptyStateProps = {
  title: string;
  description: string;
  descriptionStyle?: StyleProp<TextStyle>;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({
  title,
  description,
  descriptionStyle,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View style={styles.container} accessibilityRole="summary">
      <View style={styles.iconWrap}>
        <View style={styles.route}>
          <View style={styles.routeDot} />
          <View style={styles.routeLine} />
          <View style={[styles.routeDot, styles.routeDotEnd]} />
        </View>
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={[styles.description, descriptionStyle]}>{description}</Text>
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} variant="primary" fullWidth />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing['2xl'],
    paddingVertical: spacing['4xl'],
    gap: spacing.sm,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  route: {
    alignItems: 'center',
    gap: 3,
  },
  routeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.brand.primary,
  },
  routeDotEnd: {
    borderRadius: 2,
    backgroundColor: colors.tertiary.DEFAULT,
  },
  routeLine: {
    width: 2,
    height: 14,
    borderRadius: 1,
    backgroundColor: colors.brand.primaryMuted,
  },
  title: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.xl,
    color: colors.text.primary,
    textAlign: 'center',
  },
  description: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: typography.size.md * typography.lineHeight.normal,
    maxWidth: 340,
  },
  action: {
    marginTop: spacing.md,
  },
});
