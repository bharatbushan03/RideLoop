import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import {
  governmentIdVerifiedLabel,
  identityStatusMessage,
} from '@/components/verification/VerificationStatusBadge';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { VerificationStatus } from '@/types/verification';

type VerificationBannerProps = {
  /** Contact (phone/email) was verified via OTP */
  contactVerified: boolean;
  /** Identity verification status from backend (never self-reported) */
  identityStatus: VerificationStatus;
  /** Set only when backend status is verified */
  isGovernmentIdVerified?: boolean;
};

export function VerificationBanner({
  contactVerified,
  identityStatus,
  isGovernmentIdVerified = false,
}: VerificationBannerProps) {
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Badge label="Authentication" tone={contactVerified ? 'success' : 'neutral'} />
        <Text style={styles.text}>
          {contactVerified
            ? 'Your contact information has been verified.'
            : 'Verify your phone or email to sign in.'}
        </Text>
      </View>

      <View style={styles.row}>
        <Badge
          label="Identity verification"
          tone={
            identityStatus === 'verified'
              ? 'success'
              : identityStatus === 'pending'
                ? 'warning'
                : 'neutral'
          }
        />
        <Text style={styles.text}>{identityStatusMessage(identityStatus)}</Text>
        <Text style={styles.govId}>{governmentIdVerifiedLabel(isGovernmentIdVerified)}</Text>
      </View>

      <Text style={styles.disclaimer}>
        Signing in with a code confirms you control this contact method. It does not verify your
        government ID. RideLoop never shows &quot;verified&quot; unless the backend confirms it.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.backgroundElevated,
    borderWidth: 1,
    borderColor: colors.surface.border,
  },
  row: {
    gap: spacing.xs,
  },
  text: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    lineHeight: typography.size.sm * typography.lineHeight.normal,
  },
  govId: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.primary,
  },
  disclaimer: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    lineHeight: typography.size.xs * typography.lineHeight.relaxed,
    marginTop: spacing.xs,
  },
});
