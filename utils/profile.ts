import type { AccountStatus, Profile, RoleHint } from '@/types/database';

export function isProfileComplete(profile: Profile | null | undefined): boolean {
  if (!profile) {
    return false;
  }

  const hasName = Boolean(profile.full_name && profile.full_name.trim().length > 0);
  const isActive = profile.account_status === 'active';

  return hasName && isActive;
}

export function isAccountDisabled(status: AccountStatus | undefined): boolean {
  return status === 'suspended' || status === 'banned';
}

export function roleHintLabel(role: RoleHint): string {
  switch (role) {
    case 'driver':
      return 'Give rides';
    case 'rider':
      return 'Take rides';
    case 'both':
      return 'Both';
  }
}

export function maskContact(value: string | null | undefined): string {
  if (!value) {
    return '';
  }

  if (value.includes('@')) {
    const [local, domain] = value.split('@');
    if (!local || !domain) {
      return value;
    }
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}•••@${domain}`;
  }

  if (value.length <= 4) {
    return value;
  }

  return `•••${value.slice(-4)}`;
}
