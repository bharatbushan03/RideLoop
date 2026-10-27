import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type VerificationBannerProps = {
  /** Contact (phone/email) was verified via OTP */
  contactVerified: boolean;
  /** Profile registration was completed successfully */
  accountVerified: boolean;
};

export function VerificationBanner({ contactVerified, accountVerified }: VerificationBannerProps) {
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
        <Badge label="Account" tone={accountVerified ? 'success' : 'neutral'} />
        <Text style={styles.text}>
          {accountVerified
            ? 'Your account is verified because registration is complete.'
            : 'Complete registration to verify your account.'}
        </Text>
      </View>

      <Text style={styles.disclaimer}>
        Vehicle/RC and insurance documents are reviewed separately before you can offer a ride.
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
  disclaimer: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    lineHeight: typography.size.xs * typography.lineHeight.relaxed,
    marginTop: spacing.xs,
  },
});
