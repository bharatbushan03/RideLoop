import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { AssistantRideCard } from '@/types/assistant';

export function AssistantRideCards({
  rides,
  disabled,
  onView,
  onRequest,
}: {
  rides: AssistantRideCard[];
  disabled: boolean;
  onView: (index: number) => void;
  onRequest: (index: number) => void;
}) {
  return (
    <View style={styles.list}>
      {rides.map((ride) => (
        <View key={ride.index} style={styles.card}>
          <Text style={styles.title}>Ride {ride.index}</Text>
          <Text style={styles.line}>Driver: {ride.driverName}{ride.verified ? ' (verified)' : ''}{ride.ratingLabel ? `, rating ${ride.ratingLabel}` : ''}</Text>
          <Text style={styles.line}>Pickup: {ride.pickup}</Text>
          <Text style={styles.line}>Departure: {ride.departure}</Text>
          <Text style={styles.line}>Destination: {ride.destination}</Text>
          <Text style={styles.line}>Available seats: {ride.seats}</Text>
          <Text style={styles.line}>Price: {ride.priceLabel}</Text>
          <Text style={styles.line}>Status: {ride.status}</Text>
          {ride.pickupDistanceKm != null ? <Text style={styles.line}>Pickup distance: {ride.pickupDistanceKm} km</Text> : null}
          {ride.routeLabel ? <Text style={styles.line}>{ride.routeLabel}</Text> : null}
          <Text style={styles.match}>{ride.match}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={disabled} onPress={() => onView(ride.index)} style={styles.action}>
              <Text style={styles.actionText}>View details</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={disabled} onPress={() => onRequest(ride.index)} style={styles.action}>
              <Text style={styles.actionText}>Request this ride</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, marginTop: spacing.sm },
  card: { gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface.card },
  title: { fontFamily: typography.fontFamily.sansSemiBold, fontSize: typography.size.sm, color: colors.text.primary },
  line: { fontFamily: typography.fontFamily.sans, fontSize: typography.size.xs, lineHeight: 18, color: colors.text.primary },
  match: { fontFamily: typography.fontFamily.sans, fontSize: typography.size.xs, lineHeight: 18, color: colors.text.secondary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  action: { minHeight: 36, justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radius.md, backgroundColor: colors.brand.primarySoft },
  actionText: { fontFamily: typography.fontFamily.sansMedium, fontSize: typography.size.xs, color: colors.brand.primary },
});
