import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useDriverVerification, useVerificationStatus } from '@/hooks/use-verification';
import { DRIVER_VERIFICATION_ITEM_TYPES } from '@/types/verification';

type RidePilotGateProps = {
  children: ReactNode;
  onGoToDriverVerification: () => void;
};

/**
 * Closed-pilot gate: publishing or editing rides requires complete driver verification
 * (verified identity + license + vehicle + insurance + background check) whenever the
 * pilot's REQUIRE_DRIVER_VERIFICATION policy is on. Renders children otherwise.
 */
export function RidePilotGate({ children, onGoToDriverVerification }: RidePilotGateProps) {
  const { data: identity, isLoading: identityLoading } = useVerificationStatus();
  const { data: driver, isLoading: driverLoading } = useDriverVerification();

  if (identityLoading || driverLoading || !identity || !driver) {
    return <LoadingState message="Checking pilot verification…" />;
  }

  if (!driver.required || driver.complete) {
    return <>{children}</>;
  }

  const missing = [
    ...(identity.status !== 'verified' ? ['Identity'] : []),
    ...DRIVER_VERIFICATION_ITEM_TYPES.filter(
      (type) => driver.items.find((item) => item.type === type)?.status !== 'verified',
    ).map((type) => labelFor(type)),
  ];
  const completeCount =
    (identity.status === 'verified' ? 1 : 0) +
    driver.items.filter((item) => item.status === 'verified').length;
  const totalCount = DRIVER_VERIFICATION_ITEM_TYPES.length + 1;

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        Driver verification required
      </Text>
      <Card title="Closed pilot requirement">
        <Text style={styles.body}>
          Publishing rides requires complete driver verification: a verified identity, driving
          license, vehicle, insurance, and background check. You have {completeCount} of{' '}
          {totalCount} complete ({missing.join(', ')} missing).
        </Text>
        <Button
          label="Go to driver verification"
          fullWidth
          onPress={onGoToDriverVerification}
          style={styles.action}
        />
      </Card>
    </View>
  );
}

function labelFor(type: (typeof DRIVER_VERIFICATION_ITEM_TYPES)[number]): string {
  switch (type) {
    case 'driving_license':
      return 'driving license';
    case 'vehicle':
      return 'vehicle';
    case 'insurance':
      return 'insurance';
    case 'background_check':
      return 'background check';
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
