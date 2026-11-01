import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useAdminGenerateInvitation,
  useAdminInvitations,
  useAdminRevokeInvitation,
} from '@/hooks/use-pilot';
import { errorText } from '@/features/admin/shared';
import type { PilotInvitation, PilotInvitationStatus } from '@/types/pilot';

function invitationTone(
  status: PilotInvitationStatus,
): 'neutral' | 'accent' | 'success' | 'warning' {
  switch (status) {
    case 'pending':
      return 'neutral';
    case 'used':
      return 'success';
    case 'revoked':
      return 'warning';
    case 'expired':
      return 'neutral';
  }
}

function invitationLabel(status: PilotInvitationStatus): string {
  switch (status) {
    case 'pending':
      return 'Pending';
    case 'used':
      return 'Used';
    case 'revoked':
      return 'Revoked';
    case 'expired':
      return 'Expired';
  }
}

export function AdminInvitationsSection() {
  const { data: invitations, isLoading } = useAdminInvitations();
  const generate = useAdminGenerateInvitation();
  const revoke = useAdminRevokeInvitation();

  const [email, setEmail] = useState('');
  const [cohort, setCohort] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<string | null>(null);

  const handleGenerate = async () => {
    setError(null);
    setNewCode(null);

    try {
      const invitation = await generate.mutateAsync({
        email: email.trim() || undefined,
        cohort: cohort.trim() || undefined,
      });
      setNewCode(invitation.code);
      setEmail('');
      setCohort('');
    } catch (err) {
      setError(errorText(err));
    }
  };

  const handleRevoke = (invitation: PilotInvitation) => {
    Alert.alert(
      'Revoke invitation',
      `Revoke ${invitation.code}? Nobody will be able to redeem it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: () => {
            revoke
              .mutateAsync({
                invitationId: invitation.invitationId,
                reason: 'Revoked from dashboard',
              })
              .catch((err) => setError(errorText(err)));
          },
        },
      ],
    );
  };

  if (isLoading) {
    return <LoadingState message="Loading invitations…" />;
  }

  return (
    <View style={styles.container}>
      <Card title="Generate invitation">
        <Text style={styles.description}>
          Creates a one-time invitation code (RL-XXXXXXXX). Optionally bind it to an email and/or
          tag it with a cohort name. Share the code out-of-band with the invitee.
        </Text>

        <View style={styles.form}>
          <Input
            label="Email (optional — binds the code to this address)"
            placeholder="invitee@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Input
            label="Cohort (optional)"
            placeholder="e.g. friends-and-family"
            value={cohort}
            onChangeText={setCohort}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {newCode ? (
            <Card title="Invitation created">
              <Text style={styles.newCode}>{newCode}</Text>
              <Text style={styles.description}>
                Share this code with the invitee. They enter it when signing up; their account stays
                pending until you approve it in the Users section.
              </Text>
            </Card>
          ) : null}
          <Button
            label="Generate invitation"
            loading={generate.isPending}
            onPress={() => void handleGenerate()}
          />
        </View>
      </Card>

      <Card title={`Invitations (${invitations?.length ?? 0})`}>
        {!invitations?.length ? (
          <EmptyState
            title="No invitations yet"
            description="Generate the first invitation above."
          />
        ) : (
          <View style={styles.list}>
            {invitations.map((invitation) => (
              <View key={invitation.invitationId} style={styles.item}>
                <View style={styles.itemHeader}>
                  <Text style={styles.code}>{invitation.code}</Text>
                  <Badge
                    tone={invitationTone(invitation.status)}
                    label={invitationLabel(invitation.status)}
                  />
                </View>
                <Text style={styles.meta}>
                  {invitation.email ?? invitation.phone ?? 'No contact binding'}
                  {invitation.cohort ? ` · cohort: ${invitation.cohort}` : ''}
                </Text>
                <Text style={styles.meta}>
                  Used {invitation.uses}/{invitation.maxUses} · created by{' '}
                  {invitation.createdByName ?? '—'} ·{' '}
                  {new Date(invitation.createdAt).toLocaleDateString()}
                  {invitation.usedByName ? ` · redeemed by ${invitation.usedByName}` : ''}
                </Text>
                {invitation.status === 'pending' ? (
                  <View style={styles.itemActions}>
                    <Button
                      label="Revoke"
                      variant="danger"
                      size="sm"
                      loading={
                        revoke.isPending && revoke.variables?.invitationId === invitation.invitationId
                      }
                      onPress={() => handleRevoke(invitation)}
                    />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  description: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
    marginBottom: spacing.md,
  },
  form: {
    gap: spacing.md,
  },
  list: {
    gap: spacing.md,
  },
  item: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  code: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.text.primary,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  itemActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: spacing.xs,
  },
  newCode: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.lg,
    color: colors.brand.primary,
    marginBottom: spacing.xs,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
