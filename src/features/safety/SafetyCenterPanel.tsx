import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useDrivingRideItems, useRequestedRides } from '@/hooks/use-rides';
import { useEmergencyContacts, useLogSafetyEvent, useRideVehicle } from '@/hooks/use-safety';
import { useAuth } from '@/lib/auth-provider';
import type { SafetyCenterParams, TripSafetyContext } from '@/types/safety';
import { formatRideRoute } from '@/utils/rides';
import { SAFETY_DISCLAIMER } from '@/utils/safety';
import { ActiveTripCard } from './ActiveTripCard';
import { EmergencyContactsSection } from './EmergencyContactsSection';
import { ReportBlockSection } from './ReportBlockSection';
import { SafetyInformationSection } from './SafetyInformationSection';
import { ShareTripSection } from './ShareTripSection';
import { SosSection } from './SosSection';

type SafetyCenterPanelProps = {
  params: SafetyCenterParams;
};

export function SafetyCenterPanel({ params }: SafetyCenterPanelProps) {
  const { profile } = useAuth();
  const driving = useDrivingRideItems();
  const requested = useRequestedRides();
  const contactsQuery = useEmergencyContacts();
  const logSafetyEvent = useLogSafetyEvent();

  const rideId = params.rideId ?? params.ride?.id ?? null;
  const vehicle = useRideVehicle(rideId);

  useEffect(() => {
    logSafetyEvent('safety_center_opened', rideId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let context: TripSafetyContext | null = null;

  if (params.ride) {
    // Browsed from Find Ride — the user is not (yet) a participant, so only
    // public profile fields are available (no vehicle reveal).
    context = {
      rideId: params.ride.id,
      route: formatRideRoute(params.ride.start_label, params.ride.end_label),
      departureTime: params.ride.departure_time,
      rideStatus: params.ride.status,
      isDriver: false,
      driver: {
        userId: params.ride.driver_id,
        fullName: params.ride.driver?.full_name ?? null,
        identityVerified: params.ride.driver?.identity_verified ?? null,
      },
      passengers: [],
      vehicle: null,
    };
  } else if (rideId) {
    const drivingRide = (driving.data ?? []).find((ride) => ride.id === rideId);
    if (drivingRide) {
      context = {
        rideId,
        route: formatRideRoute(drivingRide.start_label, drivingRide.end_label),
        departureTime: drivingRide.departure_time,
        rideStatus: drivingRide.status,
        isDriver: true,
        driver: {
          userId: drivingRide.driver_id,
          fullName: profile?.full_name ?? null,
          identityVerified: null,
        },
        passengers: drivingRide.passengers.map((passenger) => ({
          userId: passenger.id,
          fullName: passenger.full_name,
          identityVerified: passenger.identity_verified,
        })),
        vehicle: vehicle.data ?? null,
      };
    } else {
      const requestedItem = (requested.data ?? []).find(
        (item) => item.ride.id === rideId && item.status === 'accepted',
      );
      if (requestedItem) {
        context = {
          rideId,
          route: formatRideRoute(requestedItem.ride.start_label, requestedItem.ride.end_label),
          departureTime: requestedItem.ride.departure_time,
          rideStatus: requestedItem.ride.status,
          isDriver: false,
          driver: {
            userId: requestedItem.ride.driver_id,
            fullName: requestedItem.driver?.full_name ?? null,
            identityVerified: requestedItem.driver?.identity_verified ?? null,
          },
          passengers: [],
          vehicle: vehicle.data ?? null,
        };
      }
    }
  }

  const counterpartId = context
    ? context.isDriver
      ? (context.passengers[0]?.userId ?? null)
      : context.driver.userId
    : null;
  const counterpartName = context
    ? context.isDriver
      ? (context.passengers[0]?.fullName ?? null)
      : context.driver.fullName
    : null;

  return (
    <View style={styles.container}>
      <Card title="Closed pilot" subtitle="Read before using the Safety Center.">
        <Text style={styles.disclaimer}>{SAFETY_DISCLAIMER}</Text>
      </Card>

      {context ? (
        <ActiveTripCard context={context} emergencyContacts={contactsQuery.data ?? []} />
      ) : null}

      <EmergencyContactsSection />

      <SosSection rideId={rideId} />

      <ShareTripSection context={context} />

      <SafetyInformationSection />

      <ReportBlockSection
        counterpartId={counterpartId}
        counterpartName={counterpartName}
        rideId={rideId}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  disclaimer: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
});
