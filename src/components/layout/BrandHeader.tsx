import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { APP_CATEGORY, APP_NAME } from '@/constants/app';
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
      <Text style={styles.category}>{APP_CATEGORY}</Text>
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
    lineHeight: 42,
    color: colors.brand.primary,
    letterSpacing: typography.letterSpacing.tight,
  },
  category: {
    ...typography.body.sm,
    color: colors.brand.primary,
    fontFamily: typography.fontFamily.sansSemiBold,
  },
  subtitle: {
    ...typography.body.lg,
    color: colors.text.secondary,
  },
});
