import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';

/**
 * Shown by the root gate when a signed-in user is not an approved pilot
 * participant. Access is decided server-side (is_user_pilot_allowed); this
 * screen explains the state and next steps.
 */
export default function PilotAccessScreen() {
  const { profile, logout } = useAuth();

  const pendingApproval = profile?.account_status === 'invited';

  return (
    <Screen scroll>
      <View style={styles.container}>
        <Text style={styles.title}>Pilot access</Text>

        <Card
          title={pendingApproval ? 'Your account is pending approval' : 'Invite-only pilot'}
          subtitle={
            pendingApproval
              ? 'Your invitation was accepted. A pilot administrator must approve your account before you can use GREENCOMMUTE — this usually happens within a day.'
              : 'GREENCOMMUTE is running as a closed pilot. Only invited and approved users can participate.'
          }
        />

        <Button label="Sign out" variant="secondary" fullWidth onPress={() => void logout()} />
      </View>
    </Screen>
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
});
