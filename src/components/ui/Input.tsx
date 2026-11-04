import { forwardRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type TextInputInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type InputProps = TextInputProps & {
  label?: string;
  helperText?: string;
  errorText?: string;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<ViewStyle>;
};

export const Input = forwardRef<TextInputInstance, InputProps>(function Input(props, ref) {
  const {
    label,
    helperText,
    errorText,
    containerStyle,
    inputStyle,
    style,
    editable = true,
    onFocus,
    onBlur,
    ...rest
  } = props;
  const hasError = Boolean(errorText);
  const [focused, setFocused] = useState(false);

  const inputProps = {
    ref,
    placeholderTextColor: colors.text.tertiary,
    editable,
    onFocus: (event: Parameters<NonNullable<TextInputProps['onFocus']>>[0]) => {
      setFocused(true);
      onFocus?.(event);
    },
    onBlur: (event: Parameters<NonNullable<TextInputProps['onBlur']>>[0]) => {
      setFocused(false);
      onBlur?.(event);
    },
    style: [
      styles.input,
      focused && !hasError && styles.inputFocused,
      hasError && styles.inputError,
      !editable && styles.inputDisabled,
      inputStyle,
      style,
    ],
    ...rest,
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput {...inputProps} />
      {hasError ? (
        <Text style={styles.error}>{errorText}</Text>
      ) : helperText ? (
        <Text style={styles.helper}>{helperText}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: spacing.xs,
  },
  label: {
    ...typography.label.lg,
    color: colors.text.primary,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.outline.strong,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.backgroundElevated,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body.lg,
    color: colors.text.primary,
  },
  inputFocused: {
    borderColor: colors.brand.primary,
  },
  inputError: {
    borderColor: colors.state.error,
  },
  inputDisabled: {
    backgroundColor: colors.brand.primarySoft,
    color: colors.text.tertiary,
  },
  helper: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.state.error,
  },
});
