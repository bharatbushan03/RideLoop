import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { SelectedLocation } from '@/types/location';
import { formatCoordinates } from '@/utils/location';

type SelectedLocationCardProps = {
  location: SelectedLocation;
  variant?: 'start' | 'destination' | 'pickup';
  onClear?: () => void;
};

export function SelectedLocationCard({
  location,
  variant = 'start',
  onClear,
}: SelectedLocationCardProps) {
  const marker = variant === 'start' ? 'A' : variant === 'destination' ? 'B' : 'P';
  const title =
    variant === 'start' ? 'Start' : variant === 'destination' ? 'Destination' : 'Pickup';

  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.header}>
        <View style={styles.marker}>
          <Text style={styles.markerText}>{marker}</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.label} numberOfLines={2}>
            {location.label}
          </Text>
        </View>
        {location.source === 'mock' ? <Badge label="Mock" tone="warning" /> : null}
      </View>
      <Text style={styles.coords}>{formatCoordinates(location.latitude, location.longitude)}</Text>
      {onClear ? (
        <Button label="Clear" variant="ghost" size="sm" onPress={onClear} style={styles.clear} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface.backgroundElevated,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  marker: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerText: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  headerText: {
    flex: 1,
    gap: spacing.xxs,
  },
  title: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: typography.letterSpacing.wide,
  },
  label: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  coords: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  clear: {
    alignSelf: 'flex-start',
  },
});
