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

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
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
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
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
    borderWidth: 1,
    borderColor: colors.neutral.transparent,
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
  size_sm: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
  },
  size_md: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
  },
  size_lg: {
    minHeight: 56,
    paddingHorizontal: spacing['2xl'],
  },
  fullWidth: {
    width: '100%',
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    fontFamily: typography.fontFamily.sansSemiBold,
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
  labelSize_sm: {
    fontSize: typography.size.sm,
  },
  labelSize_md: {
    fontSize: typography.size.md,
  },
  labelSize_lg: {
    fontSize: typography.size.lg,
  },
});
