import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { AccountStatus } from '@/types/database';

type AdminReasonActionProps = {
  label: string;
  reasonPlaceholder?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  onSubmit: (reason: string) => void | Promise<void>;
};

/** Inline "reason input + action button" used by suspend/reactivate/deactivate/resolve. */
export function AdminReasonAction({
  label,
  reasonPlaceholder = 'Reason (optional)',
  variant = 'secondary',
  loading = false,
  disabled = false,
  onSubmit,
}: AdminReasonActionProps) {
  const [reason, setReason] = useState('');

  const handlePress = () => {
    Promise.resolve(onSubmit(reason.trim()))
      .then(() => setReason(''))
      .catch(() => {});
  };

  return (
    <View style={styles.row}>
      <TextInput
        style={styles.input}
        value={reason}
        onChangeText={setReason}
        placeholder={reasonPlaceholder}
        placeholderTextColor={colors.text.tertiary}
        autoCapitalize="none"
      />
      <Button
        label={label}
        variant={variant}
        size="sm"
        loading={loading}
        disabled={disabled || loading}
        onPress={handlePress}
      />
    </View>
  );
}

export function accountStatusTone(
  status: AccountStatus,
): 'neutral' | 'success' | 'warning' | 'accent' {
  switch (status) {
    case 'active':
      return 'success';
    case 'invited':
      return 'neutral';
    case 'suspended':
      return 'warning';
    case 'banned':
      return 'accent';
  }
}

export function accountStatusLabel(status: AccountStatus): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'invited':
      return 'Invited';
    case 'suspended':
      return 'Suspended';
    case 'banned':
      return 'Banned';
  }
}

export function rowBadge(tone: 'neutral' | 'accent' | 'success' | 'warning', label: string) {
  return <Badge label={label} tone={tone} />;
}

export function errorText(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.card,
    color: colors.text.primary,
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.sm,
  },
});
