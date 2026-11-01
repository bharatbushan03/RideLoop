import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { LoadingState } from '@/components/ui/LoadingState';
import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import {
  useAdminReactivateUser,
  useAdminSetUserRole,
  useAdminSuspendUser,
  useAdminUsers,
} from '@/hooks/use-admin';
import { useAdminApproveUser } from '@/hooks/use-pilot';
import { useAuth } from '@/lib/auth-provider';
import {
  accountStatusLabel,
  accountStatusTone,
  AdminReasonAction,
  errorText,
  rowBadge,
} from '@/features/admin/shared';
import { adminRoleLabel, type AdminUser } from '@/types/admin';

type AdminUsersSectionProps = {
  isAdmin: boolean;
};

export function AdminUsersSection({ isAdmin }: AdminUsersSectionProps) {
  const { session } = useAuth();
  const { data: users, isLoading, isError, error, refetch } = useAdminUsers();
  const setRole = useAdminSetUserRole();
  const suspend = useAdminSuspendUser();
  const reactivate = useAdminReactivateUser();
  const approve = useAdminApproveUser();

  if (isLoading) {
    return <LoadingState message="Loading users…" />;
  }

  if (isError) {
    return (
      <ErrorState
        message={
          error instanceof Error
            ? error.message
            : 'Could not load pilot users. Check your connection and try again.'
        }
        onRetry={() => void refetch()}
      />
    );
  }

  if (!users?.length) {
    return <EmptyState title="No users" description="No pilot users found." />;
  }

  return (
    <View style={styles.container}>
      {users.map((user) => (
        <AdminUserCard
          key={user.userId}
          user={user}
          isSelf={user.userId === session?.user.id}
          canAct={isAdmin && user.userId !== session?.user.id}
          pendingRole={
            setRole.isPending && setRole.variables?.userId === user.userId
              ? setRole.variables.role
              : null
          }
          suspendLoading={suspend.isPending && suspend.variables?.userId === user.userId}
          reactivateLoading={
            reactivate.isPending && reactivate.variables?.userId === user.userId
          }
          approveLoading={approve.isPending && approve.variables?.userId === user.userId}
          onSetRole={(role) => setRole.mutateAsync({ userId: user.userId, role })}
          onSuspend={(reason) => suspend.mutateAsync({ userId: user.userId, reason })}
          onReactivate={(reason) => reactivate.mutateAsync({ userId: user.userId, reason })}
          onApprove={(reason) => approve.mutateAsync({ userId: user.userId, reason })}
        />
      ))}
    </View>
  );
}

type AdminUserCardProps = {
  user: AdminUser;
  isSelf: boolean;
  canAct: boolean;
  pendingRole: 'moderator' | 'admin' | 'user' | null;
  suspendLoading: boolean;
  reactivateLoading: boolean;
  approveLoading: boolean;
  onSetRole: (role: 'moderator' | 'admin' | 'user') => Promise<unknown>;
  onSuspend: (reason: string) => Promise<unknown>;
  onReactivate: (reason: string) => Promise<unknown>;
  onApprove: (reason: string) => Promise<unknown>;
};

function AdminUserCard({
  user,
  isSelf,
  canAct,
  pendingRole,
  suspendLoading,
  reactivateLoading,
  approveLoading,
  onSetRole,
  onSuspend,
  onReactivate,
  onApprove,
}: AdminUserCardProps) {
  const suspended = user.accountStatus === 'suspended';
  const name = user.fullName ?? 'this user';
  const [actionError, setActionError] = useState<string | null>(null);

  const withError = (fn: () => Promise<unknown>) => () => {
    setActionError(null);
    fn().catch((err: unknown) => setActionError(errorText(err)));
  };

  const canManage = !isSelf && canAct;

  const confirmRoleChange = (next: 'moderator' | 'admin' | 'user') => {
    const grant = next === 'admin' || (user.role === 'user' && next === 'moderator');
    const actionLabel = adminRoleLabel(next);
    Alert.alert(
      grant ? `Make ${name} ${actionLabel}?` : `Demote ${name}?`,
      grant
        ? `${actionLabel === 'Admin' ? 'Admins can access the full pilot console.' : 'Moderators can review and moderate reports and safety events.'}`
        : `${name} will lose staff privileges.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', style: 'default', onPress: withError(() => onSetRole(next)) },
      ],
    );
  };

  const confirmSuspend = (reason: string) => {
    Alert.alert(
      `Suspend ${name}?`,
      'Suspending removes pilot access immediately. You can reactivate them later.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Suspend',
          style: 'destructive',
          onPress: withError(() => onSuspend(reason)),
        },
      ],
    );
  };

  const confirmReactivate = (reason: string) => {
    Alert.alert(`Reactivate ${name}?`, `${name} will regain pilot access.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reactivate', style: 'default', onPress: withError(() => onReactivate(reason)) },
    ]);
  };

  const confirmApprove = (reason: string) => {
    Alert.alert(`Approve ${name}?`, `${name} will be admitted to the closed pilot.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Approve', style: 'default', onPress: withError(() => onApprove(reason)) },
    ]);
  };

  return (
    <Card title={user.fullName ?? 'Unknown user'}>
      <View style={styles.badges}>
        {rowBadge(
          user.role === 'admin' ? 'accent' : user.role === 'moderator' ? 'warning' : 'neutral',
          adminRoleLabel(user.role),
        )}
        {rowBadge(accountStatusTone(user.accountStatus), accountStatusLabel(user.accountStatus))}
        <VerificationStatusBadge status={user.verificationStatus} />
        {rowBadge(
          user.driverVerificationComplete ? 'success' : 'neutral',
          user.driverVerificationComplete ? 'Ride documents complete' : 'Ride documents incomplete',
        )}
      </View>
      <Text style={styles.hint}>
        Driver items: {user.driverVerificationComplete ? 'complete' : 'incomplete'} · Role hint:{' '}
        {user.roleHint ?? '—'}
      </Text>

      {canManage ? (
        <View style={styles.actions}>
          {user.accountStatus === 'invited' ? (
            <AdminReasonAction
              label="Approve"
              variant="primary"
              reasonPlaceholder="Note (optional)"
              loading={approveLoading}
              onSubmit={confirmApprove}
            />
          ) : null}

          <View style={styles.roleRow}>
            {user.role === 'user' ? (
              <>
                <Button
                  label="Make moderator"
                  variant="secondary"
                  size="sm"
                  loading={pendingRole === 'moderator'}
                  disabled={pendingRole != null && pendingRole !== 'moderator'}
                  onPress={() => confirmRoleChange('moderator')}
                />
                <Button
                  label="Make admin"
                  variant="secondary"
                  size="sm"
                  loading={pendingRole === 'admin'}
                  disabled={pendingRole != null && pendingRole !== 'admin'}
                  onPress={() => confirmRoleChange('admin')}
                />
              </>
            ) : user.role === 'moderator' ? (
              <>
                <Button
                  label="Make admin"
                  variant="secondary"
                  size="sm"
                  loading={pendingRole === 'admin'}
                  disabled={pendingRole != null && pendingRole !== 'admin'}
                  onPress={() => confirmRoleChange('admin')}
                />
                <Button
                  label="Demote to user"
                  variant="secondary"
                  size="sm"
                  loading={pendingRole === 'user'}
                  disabled={pendingRole != null && pendingRole !== 'user'}
                  onPress={() => confirmRoleChange('user')}
                />
              </>
            ) : (
              <>
                <Button
                  label="Demote to moderator"
                  variant="secondary"
                  size="sm"
                  loading={pendingRole === 'moderator'}
                  disabled={pendingRole != null && pendingRole !== 'moderator'}
                  onPress={() => confirmRoleChange('moderator')}
                />
                <Button
                  label="Demote to user"
                  variant="secondary"
                  size="sm"
                  loading={pendingRole === 'user'}
                  disabled={pendingRole != null && pendingRole !== 'user'}
                  onPress={() => confirmRoleChange('user')}
                />
              </>
            )}
          </View>

          {suspended ? (
            <AdminReasonAction
              label="Reactivate"
              variant="primary"
              reasonPlaceholder="Reason (optional)"
              loading={reactivateLoading}
              onSubmit={confirmReactivate}
            />
          ) : user.accountStatus === 'active' || user.accountStatus === 'invited' ? (
            <AdminReasonAction
              label="Suspend"
              variant="danger"
              reasonPlaceholder="Reason (optional)"
              loading={suspendLoading}
              onSubmit={confirmSuspend}
            />
          ) : null}
        </View>
      ) : null}

      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  hint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  roleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
  },
});
