import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors } from '@/constants/colors';
import { elevation, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link' | 'success';
type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  /** Keep a long label inside the button and wrap it. */
  wrapLabel?: boolean;
  /** Line limit when `wrapLabel` is set. */
  labelLines?: number;
  asChild?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  wrapLabel = false,
  labelLines = 3,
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
            variant === 'primary' || variant === 'danger' || variant === 'success'
              ? colors.text.inverse
              : colors.brand.primary
          }
        />
      ) : (
        <Text
          numberOfLines={wrapLabel ? labelLines : undefined}
          style={[styles.label, wrapLabel && styles.labelWrap]}
        >
          {label}
        </Text>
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
        wrapLabel && styles.wrap,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator
          color={
            variant === 'primary' || variant === 'danger' || variant === 'success'
              ? colors.text.inverse
              : colors.brand.primary
          }
        />
      ) : wrapLabel ? (
        <View style={styles.labelSlot}>
          <Text
            numberOfLines={labelLines}
            style={[
              styles.label,
              styles.labelWrap,
              styles[`label_${variant}`],
              styles[`labelSize_${size}`],
            ]}
          >
            {label}
          </Text>
        </View>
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
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
  },
  primary: {
    backgroundColor: colors.brand.primary,
    borderColor: colors.brand.primary,
    ...elevation.level1,
  },
  secondary: {
    backgroundColor: colors.surface.backgroundElevated,
    borderColor: colors.outline.strong,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    shadowColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  danger: {
    backgroundColor: colors.state.error,
    borderColor: colors.state.error,
    ...elevation.level1,
  },
  success: {
    backgroundColor: colors.state.success,
    borderColor: colors.state.success,
    ...elevation.level1,
  },
  link: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    shadowColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  size_sm: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: radius.lg,
  },
  size_md: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  size_lg: {
    minHeight: 56,
    paddingHorizontal: spacing['2xl'],
    paddingVertical: spacing.md,
  },
  size_xl: {
    minHeight: 64,
    paddingHorizontal: spacing['3xl'],
    paddingVertical: spacing.lg,
  },
  fullWidth: {
    width: '100%',
    alignSelf: 'stretch',
  },
  wrap: {
    flexShrink: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  disabled: {
    opacity: 0.5,
    shadowOpacity: 0,
    elevation: 0,
  },
  label: {
    fontFamily: typography.fontFamily.sansSemiBold,
    letterSpacing: 0,
  },
  labelWrap: {
    width: '100%',
    textAlign: 'center',
  },
  labelSlot: {
    width: '100%',
    alignItems: 'center',
  },
  label_primary: {
    color: colors.text.inverse,
  },
  label_secondary: {
    color: colors.brand.primary,
  },
  label_ghost: {
    color: colors.brand.primary,
  },
  label_danger: {
    color: colors.text.inverse,
  },
  label_success: {
    color: colors.text.inverse,
  },
  label_link: {
    color: colors.brand.primary,
  },
  labelSize_sm: {
    fontSize: typography.size.sm,
    lineHeight: typography.label.lg.lineHeight,
  },
  labelSize_md: {
    fontSize: typography.size.md,
    lineHeight: typography.body.lg.lineHeight,
  },
  labelSize_lg: {
    fontSize: typography.size.md,
  },
  labelSize_xl: {
    fontSize: typography.size.lg,
  },
});
