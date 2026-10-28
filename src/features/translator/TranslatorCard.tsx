import { useIsFocused } from '@react-navigation/native';
import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useTranslatorAvailability } from '@/hooks/use-translator';
import type { LiveRideSnapshot } from '@/types/live-ride';
import { LiveTranslatorPanel } from './LiveTranslatorPanel';

export function TranslatorCard({ snapshot, connected }: { snapshot: LiveRideSnapshot; connected: boolean }) {
  const focused = useIsFocused();
  const availability = useTranslatorAvailability(snapshot, connected);
  const [requestId, setRequestId] = useState<string | null>(null);
  const participants = availability.data?.participants ?? [];
  const selected = participants.find((participant) => participant.requestId === requestId);
  const localEligible = (id: string) => connected && focused && snapshot.ride.status === 'in_progress' &&
    snapshot.pickupPoints.some((point) => point.request_id === id && point.pickup_status === 'picked_up' &&
      point.confirmed_by === snapshot.ride.driver_id && Boolean(point.picked_up_at));
  const eligible = Boolean(selected?.eligible && localEligible(selected.requestId) && !availability.isError);
  const refresh = () => { availability.refetch().catch(() => undefined); };
  return (
    <Card title="Voice Translator">
      <Text style={styles.body}>
        {snapshot.ride.status === 'completed' || snapshot.ride.status === 'cancelled'
          ? 'This ride has ended. Voice translation is no longer available.'
          : 'Voice Translator unlocks after the driver confirms pickup and your ride begins.'}
      </Text>
      {availability.isError ? (
        <View style={styles.error}>
          <Text accessibilityRole="alert" style={styles.body}>Pickup eligibility could not be verified. Translation remains locked.</Text>
          <Button label="Retry eligibility check" size="sm" variant="secondary" onPress={refresh} />
        </View>
      ) : null}
      {participants.length ? participants.map((participant, index) => (
        <View key={participant.requestId} style={styles.entry}>
          {participants.length > 1 ? <Text style={styles.body}>Rider {index + 1} · booking {participant.requestId.slice(0, 8)}</Text> : null}
          <Button label="Open Live Translator" variant="secondary" fullWidth
            disabled={!participant.eligible || !localEligible(participant.requestId) || availability.isError}
            onPress={() => setRequestId(participant.requestId)} />
        </View>
      )) : <Button label="Open Live Translator" variant="secondary" fullWidth disabled />}
      <Modal visible={requestId !== null && focused} animationType="slide" onRequestClose={() => setRequestId(null)}>
        {selected && availability.data ? (
          <LiveTranslatorPanel
            key={`${snapshot.ride.id}:${selected.requestId}`}
            rideId={snapshot.ride.id} participant={selected} capabilities={availability.data.provider}
            eligible={eligible} onClose={() => setRequestId(null)} onRetry={refresh}
          />
        ) : (
          <View style={styles.unavailable}>
            <Text style={styles.body}>This booking is no longer eligible. Translation has stopped.</Text>
            <Button label="Exit translator" onPress={() => setRequestId(null)} />
          </View>
        )}
      </Modal>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: typography.fontFamily.sans, fontSize: typography.size.sm, color: colors.text.secondary, lineHeight: 21 },
  error: { gap: spacing.sm },
  entry: { gap: spacing.sm },
  unavailable: { flex: 1, padding: spacing.lg, gap: spacing.md, justifyContent: 'center' },
});
