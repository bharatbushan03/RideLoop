import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type TabTone = 'info' | 'warning' | 'success' | 'error';

export const TAB_TONES: Record<TabTone, { solid: string; soft: string }> = {
  info: { solid: colors.state.info, soft: colors.state.infoSoft },
  warning: { solid: colors.state.warning, soft: colors.state.warningSoft },
  success: { solid: colors.state.success, soft: colors.state.successSoft },
  error: { solid: colors.state.error, soft: colors.state.errorSoft },
};

type SegmentedTabsProps<T extends string> = {
  options: { key: T; label: string; count?: number; tone?: TabTone }[];
  value: T;
  onChange: (key: T) => void;
};

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
}: SegmentedTabsProps<T>) {
  return (
    <View style={styles.container} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.key === value;
        const tone = option.tone ? TAB_TONES[option.tone] : null;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={
              option.count == null ? option.label : `${option.label}, ${option.count}`
            }
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [
              styles.tab,
              tone && { backgroundColor: tone.soft, borderColor: tone.solid },
              selected && (tone ? { backgroundColor: tone.solid, borderColor: tone.solid } : styles.tabSelected),
              pressed && !selected && styles.tabPressed,
            ]}
          >
            <Text
              style={[
                styles.label,
                tone && { color: tone.solid },
                selected && styles.labelSelected,
              ]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
            {option.count == null ? null : (
              <View style={[styles.count, tone && { backgroundColor: colors.surface.backgroundElevated }, selected && styles.countSelected]}>
                <Text
                  style={[
                    styles.countText,
                    tone && { color: tone.solid },
                    selected && styles.countTextSelected,
                  ]}
                >
                  {option.count}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tab: {
    flexGrow: 1,
    flexBasis: '47%',
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.backgroundElevated,
    borderWidth: 1,
    borderColor: colors.outline.strong,
  },
  tabSelected: {
    backgroundColor: colors.brand.primary,
    borderColor: colors.brand.primary,
  },
  tabPressed: {
    backgroundColor: colors.brand.primarySoft,
  },
  label: {
    flexShrink: 1,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
  },
  labelSelected: {
    color: colors.text.inverse,
  },
  count: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.primarySoft,
  },
  countSelected: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  countText: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
  },
  countTextSelected: {
    color: colors.text.inverse,
  },
});
