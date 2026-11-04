import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Figure } from '@/components/ui/Figure';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { RootStackParamList } from '@/navigation';
import type { RideSuccessParams } from '@/types/rides';
import { formatDepartureTime, formatRideRoute } from '@/utils/rides';

type RideSuccessPanelProps = {
  params: RideSuccessParams;
};

type RideSuccessNavigationProp = NativeStackNavigationProp<RootStackParamList, 'RideSuccess'>;

export function RideSuccessPanel({ params }: RideSuccessPanelProps) {
  const navigation = useNavigation<RideSuccessNavigationProp>();
  const { ride, isUpdate } = params;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.check} accessibilityElementsHidden>
          ✓
        </Text>
        <Text style={styles.title} accessibilityRole="header">
          {isUpdate ? 'Ride updated' : 'Ride published'}
        </Text>
        <Text style={styles.subtitle}>
          {isUpdate
            ? 'Your changes are live. Riders will see the updated details.'
            : 'Your ride is now live. Riders can find it and request a seat.'}
        </Text>
      </View>

      <Card title={formatRideRoute(ride.start_label, ride.end_label)}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Departure</Text>
          <Text style={styles.rowValue}>{formatDepartureTime(ride.departure_time)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Seats</Text>
          <Text style={styles.rowValue}>
            <Figure>{ride.seats_available}</Figure>
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Price</Text>
          <Text style={styles.rowValue}>
            {ride.is_free || ride.price_per_km == null ? (
              'Free ride'
            ) : (
              <>
                ₹<Figure>{ride.price_per_km.toFixed(2)}</Figure>/km
              </>
            )}
          </Text>
        </View>
        <Text style={styles.hint}>You can edit or cancel this ride from My Rides at any time.</Text>
      </Card>

      <Button
        label="View my rides"
        fullWidth
        onPress={() =>
          navigation.navigate(routes.tabs, {
            screen: routes.myRides,
          })
        }
      />
      {!isUpdate ? (
        <Button
          label="Offer another ride"
          variant="ghost"
          fullWidth
          onPress={() =>
            navigation.navigate(routes.tabs, {
              screen: routes.offerRide,
              params: { reset: true },
            })
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  header: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  check: {
    width: 64,
    height: 64,
    borderRadius: 999,
    backgroundColor: colors.state.successSoft,
    color: colors.state.success,
    textAlign: 'center',
    lineHeight: 64,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size['3xl'],
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.lg,
    paddingVertical: spacing.xs,
  },
  rowLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  rowValue: {
    flex: 1,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    textAlign: 'right',
  },
  hint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.md,
  },
});
