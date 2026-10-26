import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useEmergencyContacts, useSos } from '@/hooks/use-safety';
import type { SosResult } from '@/types/safety';
import { SAFETY_DISCLAIMER, SOS_WORKFLOW_STEPS, sosResultMessage } from '@/utils/safety';

type SosSectionProps = {
  rideId: string | null;
};

/**
 * SOS with an honest workflow. The app records an audited safety event; it
 * never calls emergency numbers and never claims to. Whether emergency
 * contacts are notified depends on an actually-available regional
 * integration (none in this pilot) — the result shown is verbatim what
 * happened.
 */
export function SosSection({ rideId }: SosSectionProps) {
  const sos = useSos();
  const contactsQuery = useEmergencyContacts();
  const [result, setResult] = useState<SosResult | null>(null);
  const [showWorkflow, setShowWorkflow] = useState(false);

  const contactsConfigured = (contactsQuery.data ?? []).length;

  const handleSos = () => {
    Alert.alert(
      'Activate SOS?',
      'GREENCOMMUTE will record a safety event in your private safety log. This app does not call emergency services.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Activate SOS',
          style: 'destructive',
          onPress: () => void runSos(),
        },
      ],
    );
  };

  const runSos = async () => {
    try {
      const sosResult = await sos.mutateAsync({ rideId });
      setResult(sosResult);
    } catch (err) {
      Alert.alert(
        'SOS could not be activated',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  return (
    <Card
      title="SOS"
      subtitle="For when you feel unsafe. No emergency service is dialed. Records a private safety log."
    >
      <Button
        label="Activate SOS"
        variant="danger"
        fullWidth
        size="lg"
        loading={sos.isPending}
        onPress={handleSos}
      />

      {result ? (
        <View style={styles.resultBox}>
          <Text style={styles.resultTitle}>SOS recorded</Text>
          <Text style={styles.resultBody}>{sosResultMessage(result)}</Text>
        </View>
      ) : null}

      <Button
        label={showWorkflow ? 'Hide what happens next' : 'What happens when I press SOS?'}
        variant="ghost"
        size="sm"
        onPress={() => setShowWorkflow((current) => !current)}
      />

      {showWorkflow ? (
        <View style={styles.workflow}>
          {SOS_WORKFLOW_STEPS.map((step, index) => (
            <Text key={step} style={styles.step}>
              {index + 1}. {step}
            </Text>
          ))}
        </View>
      ) : null}

      <Text style={styles.note}>
        {contactsConfigured} emergency contact{contactsConfigured === 1 ? '' : 's'} configured.
        {contactsConfigured === 0
          ? ' Add contacts above — a regional integration would notify them if one were available.'
          : ' They are not messaged automatically in this pilot.'}
      </Text>

      <Text style={styles.disclaimer}>{SAFETY_DISCLAIMER}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  resultBox: {
    marginTop: spacing.md,
    padding: spacing.sm,
    borderRadius: 12,
    backgroundColor: colors.state.errorSoft,
    gap: 2,
  },
  resultTitle: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
  resultBody: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.primary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
  workflow: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  step: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
  note: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.md,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
  disclaimer: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.xs,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
});
