import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';
type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  asChild?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  style,
  asChild,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return asChild ? (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={style}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={
            variant === 'primary' || variant === 'danger'
              ? colors.text.inverse
              : colors.brand.primary
          }
        />
      ) : (
        <Text style={styles.label}>{label}</Text>
      )}
    </Pressable>
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        styles[`size_${size}`],
        fullWidth && styles.fullWidth,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator
          color={
            variant === 'primary' || variant === 'danger'
              ? colors.text.inverse
              : colors.brand.primary
          }
        />
      ) : (
        <Text style={[styles.label, styles[`label_${variant}`], styles[`labelSize_${size}`]]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
  },
  primary: {
    backgroundColor: colors.brand.primary,
    borderColor: colors.brand.primary,
  },
  secondary: {
    backgroundColor: colors.brand.primarySoft,
    borderColor: colors.surface.border,
  },
  ghost: {
    backgroundColor: colors.neutral.transparent,
    borderColor: colors.surface.border,
  },
  danger: {
    backgroundColor: colors.state.error,
    borderColor: colors.state.error,
  },
  link: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  size_sm: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  size_md: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  size_lg: {
    minHeight: 56,
    paddingHorizontal: spacing['2xl'],
    paddingVertical: spacing.sm,
  },
  size_xl: {
    minHeight: 64,
    paddingHorizontal: spacing['3xl'],
    paddingVertical: spacing.md,
  },
  fullWidth: {
    width: '100%',
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    fontFamily: typography.fontFamily.sansSemiBold,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },
  label_primary: {
    color: colors.text.inverse,
  },
  label_secondary: {
    color: colors.brand.primary,
  },
  label_ghost: {
    color: colors.text.primary,
  },
  label_danger: {
    color: colors.text.inverse,
  },
  label_link: {
    color: colors.brand.primary,
  },
  labelSize_sm: {
    fontSize: typography.size.xs,
  },
  labelSize_md: {
    fontSize: typography.size.sm,
  },
  labelSize_lg: {
    fontSize: typography.size.md,
  },
  labelSize_xl: {
    fontSize: typography.size.lg,
  },
});
