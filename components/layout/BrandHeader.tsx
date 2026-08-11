import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { APP_NAME } from '@/constants/app';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type BrandHeaderProps = {
  subtitle?: string;
  showPilotBadge?: boolean;
};

export function BrandHeader({ subtitle, showPilotBadge = true }: BrandHeaderProps) {
  return (
    <View style={styles.container}>
      {showPilotBadge ? <Badge label="Closed pilot" tone="accent" /> : null}
      <Text style={styles.brand}>{APP_NAME}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  brand: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['3xl'],
    color: colors.brand.primary,
    letterSpacing: typography.letterSpacing.tight,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
});
