import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type BadgeProps = {
  label: string;
  tone?: 'neutral' | 'accent' | 'success' | 'warning';
};

export function Badge({ label, tone = 'neutral' }: BadgeProps) {
  return (
    <View style={[styles.base, styles[tone]]}>
      <Text style={[styles.text, styles[`text_${tone}`]]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  neutral: {
    backgroundColor: colors.brand.primarySoft,
  },
  accent: {
    backgroundColor: colors.brand.accentSoft,
  },
  success: {
    backgroundColor: colors.state.successSoft,
  },
  warning: {
    backgroundColor: colors.state.warningSoft,
  },
  text: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
  },
  text_neutral: {
    color: colors.brand.primary,
  },
  text_accent: {
    color: colors.brand.accent,
  },
  text_success: {
    color: colors.state.success,
  },
  text_warning: {
    color: colors.state.warning,
  },
});
