import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useRedeemInvitation } from '@/hooks/use-pilot';
import { useAuth } from '@/lib/auth-provider';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Shown by the root gate when a signed-in user is not an approved pilot
 * participant. Access is decided server-side (is_user_pilot_allowed); this
 * screen only explains the state and lets the user redeem an invitation code
 * they may have skipped during sign-in.
 */
export default function PilotAccessScreen() {
  const { profile, logout } = useAuth();
  const redeem = useRedeemInvitation();
  const setInvitationCode = useAuthStore((state) => state.setInvitationCode);

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const pendingApproval = profile?.account_status === 'invited';

  const handleRedeem = async () => {
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Enter your invitation code.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      await redeem.mutateAsync(trimmed);
      setInvitationCode('');
      setSuccess(true);
      setCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This invitation code could not be redeemed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <View style={styles.container}>
        <Text style={styles.title}>Pilot access</Text>

        <Card
          title={pendingApproval ? 'Your account is pending approval' : 'Invite-only pilot'}
          subtitle={
            pendingApproval
              ? 'Your invitation was accepted. A pilot administrator must approve your account before you can use RideLoop — this usually happens within a day.'
              : 'RideLoop is running as a closed pilot. Only invited and approved users can participate.'
          }
        />

        {success ? (
          <Card title="Invitation accepted">
            <Text style={styles.successText}>
              Your invitation has been redeemed. Your account is now pending approval by the pilot
              team — check back soon.
            </Text>
          </Card>
        ) : (
          <Card title="Have an invitation code?">
            <Text style={styles.bodyText}>
              Enter the code you received from the pilot team to link it to your account.
            </Text>
            <View style={styles.form}>
              <Input
                placeholder="RL-XXXXXXXX"
                value={code}
                onChangeText={setCode}
                autoCapitalize="characters"
                autoCorrect={false}
                errorText={error ?? undefined}
              />
              <Button
                label="Redeem invitation"
                fullWidth
                loading={loading}
                onPress={() => void handleRedeem()}
              />
            </View>
          </Card>
        )}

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
  bodyText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginBottom: spacing.md,
  },
  successText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  form: {
    gap: spacing.md,
  },
});
