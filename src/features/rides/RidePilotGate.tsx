import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useDriverVerification } from '@/hooks/use-verification';
import {
  DRIVER_VERIFICATION_ITEM_TYPES,
  type DriverVerificationItemType,
} from '@/types/verification';

type RidePilotGateProps = {
  children: ReactNode;
  onGoToDriverVerification: () => void;
};

/**
 * Publishing rides requires admin-approved vehicle/RC and insurance documents.
 * Riders do not pass through this gate when they search for or request rides.
 */
export function RidePilotGate({ children, onGoToDriverVerification }: RidePilotGateProps) {
  const {
    data: driver,
    isLoading: driverLoading,
    isError: driverError,
    refetch: refetchDriver,
  } = useDriverVerification();

  if (driverLoading) {
    return <LoadingState message="Checking offer-a-ride documents…" />;
  }

  if (driverError || !driver) {
    return (
      <ErrorState
        message="Could not check your offer-a-ride documents. Check your connection and try again."
        onRetry={() => void refetchDriver()}
      />
    );
  }

  if (!driver.required || driver.complete) {
    return <>{children}</>;
  }

  const incomplete: DriverVerificationItemType[] = DRIVER_VERIFICATION_ITEM_TYPES.filter(
    (type) => driver.items.find((item) => item.type === type)?.status !== 'verified',
  );
  const pending = incomplete.filter(
    (type) => driver.items.find((item) => item.type === type)?.status === 'pending',
  );
  const missing = incomplete.filter(
    (type) => driver.items.find((item) => item.type === type)?.status !== 'pending',
  );
  const completeCount = driver.items.filter((item) => item.status === 'verified').length;
  const totalCount = DRIVER_VERIFICATION_ITEM_TYPES.length;

  const pendingCopy =
    pending.length > 0
      ? ` ${pending.length} item${pending.length === 1 ? ' is' : 's are'} still under review.`
      : '';

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Admin approval required to offer rides
      </Text>
      <Card title="Vehicle documents required">
        <Text style={styles.body}>
          To offer a ride, submit your vehicle details and RC plus your insurance document. An admin
          must review and approve both documents. You have {completeCount} of {totalCount} complete
          {missing.length > 0 ? ` (${missing.map(labelFor).join(', ')} not started)` : ''}.
          {pendingCopy}
        </Text>
        <Button
          label="Open offer ride documents"
          fullWidth
          onPress={onGoToDriverVerification}
          style={styles.action}
        />
      </Card>
    </View>
  );
}

function labelFor(type: DriverVerificationItemType): string {
  switch (type) {
    case 'vehicle':
      return 'vehicle details & RC';
    case 'insurance':
      return 'insurance';
    default:
      return 'driver verification item';
  }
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
  body: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  action: {
    marginTop: spacing.lg,
  },
});
