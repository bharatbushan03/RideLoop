import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { RoleHint } from '@/types/database';
import { roleHintLabel } from '@/utils/profile';

type RoleHintSelectorProps = {
  value: RoleHint;
  onChange: (value: RoleHint) => void;
};

const OPTIONS: RoleHint[] = ['driver', 'rider', 'both'];

export function RoleHintSelector({ value, onChange }: RoleHintSelectorProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>How do you plan to use GREENCOMMUTE?</Text>
      <View style={styles.options}>
        {OPTIONS.map((option) => {
          const selected = value === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(option)}
              style={[styles.option, selected && styles.optionSelected]}
            >
              <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                {roleHintLabel(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  label: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  options: {
    gap: spacing.sm,
  },
  option: {
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radius.md,
    padding: spacing.lg,
    backgroundColor: colors.surface.backgroundElevated,
  },
  optionSelected: {
    borderColor: colors.brand.primary,
    backgroundColor: colors.brand.primarySoft,
  },
  optionText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  optionTextSelected: {
    color: colors.brand.primary,
  },
});
