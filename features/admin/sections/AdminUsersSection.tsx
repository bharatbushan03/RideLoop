import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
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
  const { data: users, isLoading } = useAdminUsers();
  const setRole = useAdminSetUserRole();
  const suspend = useAdminSuspendUser();
  const reactivate = useAdminReactivateUser();
  const approve = useAdminApproveUser();

  if (isLoading) {
    return <LoadingState message="Loading users…" />;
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
          setRoleLoading={setRole.isPending}
          suspendLoading={suspend.isPending}
          reactivateLoading={reactivate.isPending}
          approveLoading={approve.isPending}
          error={
            setRole.isError || suspend.isError || reactivate.isError || approve.isError
              ? errorText(setRole.error ?? suspend.error ?? reactivate.error ?? approve.error)
              : null
          }
          onSetRole={(next) => void setRole.mutateAsync({ userId: user.userId, role: next })}
          onSuspend={(reason) => void suspend.mutateAsync({ userId: user.userId, reason })}
          onReactivate={(reason) => void reactivate.mutateAsync({ userId: user.userId, reason })}
          onApprove={(reason) => void approve.mutateAsync({ userId: user.userId, reason })}
        />
      ))}
    </View>
  );
}

type AdminUserCardProps = {
  user: AdminUser;
  isSelf: boolean;
  canAct: boolean;
  setRoleLoading: boolean;
  suspendLoading: boolean;
  reactivateLoading: boolean;
  approveLoading: boolean;
  error: string | null;
  onSetRole: (role: 'moderator' | 'admin' | 'user') => void;
  onSuspend: (reason: string) => void;
  onReactivate: (reason: string) => void;
  onApprove: (reason: string) => void;
};

function AdminUserCard({
  user,
  isSelf,
  canAct,
  setRoleLoading,
  suspendLoading,
  reactivateLoading,
  approveLoading,
  error,
  onSetRole,
  onSuspend,
  onReactivate,
  onApprove,
}: AdminUserCardProps) {
  const suspended = user.accountStatus === 'suspended';
  const identityBadge = <VerificationStatusBadge status={user.verificationStatus} />;

  return (
    <Card
      title={user.fullName ?? 'Unknown user'}
      subtitle={
        isSelf
          ? 'You (your own role cannot be changed)'
          : `${user.fullName ? user.fullName : 'Unknown user'}`
      }
    >
      <View style={styles.badges}>
        {rowBadge(
          user.role === 'admin' ? 'accent' : user.role === 'moderator' ? 'warning' : 'neutral',
          adminRoleLabel(user.role),
        )}
        {rowBadge(accountStatusTone(user.accountStatus), accountStatusLabel(user.accountStatus))}
        {identityBadge}
        <VerificationStatusBadge
          status={user.driverVerificationComplete ? 'verified' : 'unverified'}
        />
      </View>
      <Text style={styles.hint}>
        Driver items: {user.driverVerificationComplete ? 'complete' : 'incomplete'} · Role hint:{' '}
        {user.roleHint ?? '—'}
      </Text>

      {canAct ? (
        <View style={styles.actions}>
          {user.accountStatus === 'invited' ? (
            <AdminReasonAction
              label="Approve"
              variant="primary"
              reasonPlaceholder="Note (optional)"
              loading={approveLoading}
              onSubmit={onApprove}
            />
          ) : null}

          <View style={styles.roleRow}>
            {user.role === 'user' ? (
              <>
                <Button
                  label="Make moderator"
                  variant="secondary"
                  size="sm"
                  loading={setRoleLoading}
                  onPress={() => onSetRole('moderator')}
                />
                <Button
                  label="Make admin"
                  variant="secondary"
                  size="sm"
                  loading={setRoleLoading}
                  onPress={() => onSetRole('admin')}
                />
              </>
            ) : user.role === 'moderator' ? (
              <>
                <Button
                  label="Make admin"
                  variant="secondary"
                  size="sm"
                  loading={setRoleLoading}
                  onPress={() => onSetRole('admin')}
                />
                <Button
                  label="Demote to user"
                  variant="secondary"
                  size="sm"
                  loading={setRoleLoading}
                  onPress={() => onSetRole('user')}
                />
              </>
            ) : (
              <>
                <Button
                  label="Demote to moderator"
                  variant="secondary"
                  size="sm"
                  loading={setRoleLoading}
                  onPress={() => onSetRole('moderator')}
                />
                <Button
                  label="Demote to user"
                  variant="secondary"
                  size="sm"
                  loading={setRoleLoading}
                  onPress={() => onSetRole('user')}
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
              onSubmit={onReactivate}
            />
          ) : user.accountStatus === 'active' || user.accountStatus === 'invited' ? (
            <AdminReasonAction
              label="Suspend"
              variant="danger"
              reasonPlaceholder="Reason (optional)"
              loading={suspendLoading}
              onSubmit={onSuspend}
            />
          ) : null}
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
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
