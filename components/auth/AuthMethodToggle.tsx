import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { AuthChannel } from '@/stores/auth-store';

type AuthMethodToggleProps = {
  value: AuthChannel;
  onChange: (value: AuthChannel) => void;
};

export function AuthMethodToggle({ value, onChange }: AuthMethodToggleProps) {
  return (
    <View style={styles.container}>
      {(['email', 'phone'] as AuthChannel[]).map((method) => {
        const selected = value === method;
        return (
          <Pressable
            key={method}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(method)}
            style={[styles.tab, selected && styles.tabSelected]}
          >
            <Text style={[styles.tabText, selected && styles.tabTextSelected]}>
              {method === 'email' ? 'Email' : 'Phone'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.brand.primarySoft,
    borderRadius: radius.md,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
  },
  tabSelected: {
    backgroundColor: colors.surface.backgroundElevated,
  },
  tabText: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  tabTextSelected: {
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.sansSemiBold,
  },
});
