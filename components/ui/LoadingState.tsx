import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export type LoadingStateProps = {
  message?: string;
  fullScreen?: boolean;
};

export function LoadingState({ message = 'Loading…', fullScreen = false }: LoadingStateProps) {
  return (
    <View
      style={[styles.container, fullScreen && styles.fullScreen]}
      accessibilityRole="progressbar"
    >
      <ActivityIndicator size="large" color={colors.brand.primary} />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing['2xl'],
  },
  fullScreen: {
    flex: 1,
    backgroundColor: colors.surface.background,
  },
  message: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.md,
    color: colors.text.secondary,
  },
});
