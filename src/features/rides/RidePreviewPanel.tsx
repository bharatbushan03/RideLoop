import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MapPreview } from '@/components/location';
import { Button } from '@/components/ui/Button';
import { Figure } from '@/components/ui/Figure';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { directionLabel } from '@/constants/miet';
import { routes } from '@/constants/routes';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useCreateRide } from '@/hooks/use-rides';
import { useAuth } from '@/lib/auth-provider';
import { trackEvent } from '@/services/analytics';
import type { RootStackParamList } from '@/navigation';
import type { RideDraftParams } from '@/types/rides';
import type { SelectedLocation } from '@/types/location';
import { locationFromRide } from '@/utils/ride-validation';
import { formatDepartureTime } from '@/utils/rides';

type RidePreviewPanelProps = {
  params: RideDraftParams;
};

type RidePreviewNavigationProp = NativeStackNavigationProp<RootStackParamList, 'RidePreview'>;

export function RidePreviewPanel({ params }: RidePreviewPanelProps) {
  const navigation = useNavigation<RidePreviewNavigationProp>();
  const { organization } = useAuth();
  const createRide = useCreateRide();
  const [error, setError] = useState<string | null>(null);

  const start: SelectedLocation = locationFromRide(
    params.startPlaceId,
    params.startLabel,
    params.startLat,
    params.startLng,
  );
  const end: SelectedLocation = locationFromRide(
    params.endPlaceId,
    params.endLabel,
    params.endLat,
    params.endLng,
  );

  useEffect(() => {
    trackEvent('ride_viewed', { context: 'preview' });
  }, []);

  const handlePublish = async () => {
    setError(null);
    try {
      const ride = await createRide.mutateAsync({
        startLabel: params.startLabel,
        startLat: params.startLat,
        startLng: params.startLng,
        endLabel: params.endLabel,
        endLat: params.endLat,
        endLng: params.endLng,
        departureTime: params.departureTime,
        seatsAvailable: params.seatsAvailable,
        isFree: params.isFree,
        pricePerKm: params.pricePerKm,
        direction: params.direction,
        vehicleMake: params.vehicleMake ?? undefined,
        vehicleModel: params.vehicleModel ?? undefined,
        vehiclePlate: params.vehiclePlate ?? undefined,
      });
      navigation.replace(routes.rideSuccess, { ride, isUpdate: false });
    } catch (err: any) {
      console.error('Ride publish error:', err);
      const errorMsg = err?.message || err?.error?.message || 'Could not publish the ride.';
      setError(errorMsg);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Preview your ride
      </Text>
      <Text style={styles.subtitle} numberOfLines={3} ellipsizeMode="tail">
        Check the details below before publishing. Riders will see your route, departure time,
        seats, and price — never your phone number.
      </Text>

      <MapPreview start={start} end={end} />

      <Card title="Trip summary">
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Direction</Text>
          <Text style={styles.rowValue} numberOfLines={3}>
            {directionLabel(params.direction, organization?.name)}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>From</Text>
          <Text style={styles.rowValue}>{params.startLabel}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>To</Text>
          <Text style={styles.rowValue}>{params.endLabel}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Departure</Text>
          <Text style={styles.rowValue}>{formatDepartureTime(params.departureTime)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Seats</Text>
          <Text style={styles.rowValue}>
            <Figure>{params.seatsAvailable}</Figure>
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Price</Text>
          <Text style={styles.rowValue}>
            {params.isFree || params.pricePerKm == null ? (
              'Free ride'
            ) : (
              <>
                ₹<Figure>{params.pricePerKm.toFixed(2)}</Figure>/km
              </>
            )}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Vehicle</Text>
          <Text style={styles.rowValue}>
            {[params.vehicleMake, params.vehicleModel].filter(Boolean).join(' ') || 'Not selected'}
            {params.vehiclePlate ? ` · ${params.vehiclePlate}` : ''}
          </Text>
        </View>
      </Card>

      <Card title="Before you publish">
        <Text style={styles.note}>
          • Departure must stay in the future — you can edit the ride after publishing.
        </Text>
        <Text style={styles.note}>
          • Riders pay drivers directly; GREENCOMMUTE does not process payments.
        </Text>
        <Text style={styles.note}>• Your phone number and email are never shown to riders.</Text>
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Button
        label="Publish ride"
        fullWidth
        loading={createRide.isPending}
        onPress={() => void handlePublish()}
      />
      <Button
        label="Edit details"
        variant="ghost"
        fullWidth
        disabled={createRide.isPending}
        onPress={() => navigation.goBack()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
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
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.lg,
    paddingVertical: spacing.xs,
  },
  rowLabel: {
    flexShrink: 0,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  rowValue: {
    flex: 1,
    flexShrink: 1,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    textAlign: 'right',
  },
  note: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginBottom: spacing.xs,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
