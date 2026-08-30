import { useState } from 'react';
import { Share, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useLogSafetyEvent } from '@/hooks/use-safety';
import type { TripSafetyContext } from '@/types/safety';
import { buildTripShareText } from '@/utils/safety';

type ShareTripSectionProps = {
  context: TripSafetyContext | null;
};

/**
 * Shares the trip with someone the user trusts. Only public trip info is
 * shared — never phone numbers, emails, or vehicle plates.
 */
export function ShareTripSection({ context }: ShareTripSectionProps) {
  const logSafetyEvent = useLogSafetyEvent();
  const [sharing, setSharing] = useState(false);

  const handleShare = async () => {
    if (!context) {
      return;
    }
    setSharing(true);
    try {
      await Share.share({ message: buildTripShareText(context) });
      logSafetyEvent('trip_shared', context.rideId, {
        route: context.route,
      });
    } catch {
      // Share sheet dismissed or failed — nothing to audit.
    } finally {
      setSharing(false);
    }
  };

  return (
    <Card
      title="Share trip"
      subtitle="Let someone you trust follow along — shares route, departure, and status only."
    >
      <Button
        label={context ? 'Share this trip' : 'Open from an active trip to share it'}
        variant="secondary"
        size="sm"
        disabled={!context}
        loading={sharing}
        onPress={() => void handleShare()}
      />
      <Text style={styles.note}>
        Sharing includes the route, departure, and status — never your phone number, email, or
        vehicle plate.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  note: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.sm,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
});
