import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/colors';
import { env } from '@/lib/env';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

/** Shown in local dev to point developers at Mailpit for email OTP. */
export function LocalDevAuthHint() {
  if (!env.isDev || !env.supabaseUrl.includes('127.0.0.1')) {
    return null;
  }

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Local dev: email OTP</Text>
      <Text style={styles.body}>
        Codes are captured by Mailpit on your computer — not sent to real inboxes.
      </Text>
      <Text style={styles.link}>Open http://127.0.0.1:54324 on this machine</Text>
      <Text style={styles.body}>
        Phone testing (no SMS): use +1 555 000 9999 and code 123456
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.state.infoSoft,
    borderWidth: 1,
    borderColor: colors.state.info,
  },
  title: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.state.info,
  },
  body: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.secondary,
    lineHeight: typography.size.xs * typography.lineHeight.relaxed,
  },
  link: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.brand.primary,
  },
});
