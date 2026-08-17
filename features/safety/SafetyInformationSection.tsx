import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { SAFETY_DISCLAIMER, SAFETY_INFORMATION_ITEMS } from '@/utils/safety';

export function SafetyInformationSection() {
  return (
    <Card title="Safety information">
      {SAFETY_INFORMATION_ITEMS.map((item) => (
        <Text key={item} style={styles.item}>
          • {item}
        </Text>
      ))}
      <View style={styles.disclaimerBox}>
        <Text style={styles.disclaimerLabel}>Closed-pilot disclaimer</Text>
        <Text style={styles.disclaimer}>{SAFETY_DISCLAIMER}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  item: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
    marginBottom: spacing.xs,
  },
  disclaimerBox: {
    marginTop: spacing.md,
    padding: spacing.sm,
    borderRadius: 12,
    backgroundColor: colors.state.warningSoft,
    gap: 2,
  },
  disclaimerLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.state.warning,
  },
  disclaimer: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.primary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
});
