import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { EmergencyContact, TripSafetyContext } from '@/types/safety';
import { vehicleLine } from '@/types/safety';
import { formatDepartureTime, rideStatusLabel } from '@/utils/rides';
import { maskContact } from '@/utils/profile';

type ActiveTripCardProps = {
  context: TripSafetyContext;
  emergencyContacts: EmergencyContact[];
};

/**
 * The active-trip safety view: identity, vehicle (when available), route,
 * departure, status, and the user's emergency contacts. Safety actions (SOS,
 * share, report, block) live in their own sections on the same screen.
 */
export function ActiveTripCard({ context, emergencyContacts }: ActiveTripCardProps) {
  const vehicle = vehicleLine(context.vehicle);

  const identityRow = (
    label: string,
    participant: TripSafetyContext['driver'],
    isSelf: boolean,
  ) => (
    <View style={styles.row} key={label}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>
        {participant.fullName ?? (isSelf ? 'You' : 'Unknown')}
        {participant.identityVerified ? ' · Verified' : ''}
      </Text>
    </View>
  );

  return (
    <Card title="Active trip" subtitle="What this ride looks like from the Safety Center.">
      {identityRow('Driver', context.driver, context.isDriver)}
      {context.isDriver
        ? context.passengers.map((passenger, index) =>
            identityRow(`Passenger ${index + 1}`, passenger, false),
          )
        : null}
      {context.passengers.length === 0 && !context.isDriver ? (
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Your seat</Text>
          <Text style={styles.rowValue}>Booked on this ride</Text>
        </View>
      ) : null}

      <View style={styles.row}>
        <Text style={styles.rowLabel}>Vehicle</Text>
        <Text style={styles.rowValue}>
          {vehicle ?? 'No vehicle details provided by the driver'}
        </Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.rowLabel}>Route</Text>
        <Text style={styles.rowValue}>{context.route}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.rowLabel}>Departure</Text>
        <Text style={styles.rowValue}>{formatDepartureTime(context.departureTime)}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.rowLabel}>Status</Text>
        <Text style={styles.rowValue}>{rideStatusLabel(context.rideStatus)}</Text>
      </View>

      <View style={styles.contacts}>
        <Text style={styles.contactsLabel}>Your emergency contacts</Text>
        {emergencyContacts.length === 0 ? (
          <Text style={styles.contactsEmpty}>
            None configured — add contacts above so the SOS flow has someone to rely on.
          </Text>
        ) : (
          emergencyContacts.map((contact) => (
            <Text key={contact.id} style={styles.contactLine}>
              {contact.full_name} · {maskContact(contact.phone)}
            </Text>
          ))
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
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
  contacts: {
    marginTop: spacing.md,
    padding: spacing.sm,
    borderRadius: 12,
    backgroundColor: colors.surface.background,
    gap: 2,
  },
  contactsLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    marginBottom: 2,
  },
  contactsEmpty: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  contactLine: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
  },
});
