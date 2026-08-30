import { supabase } from '@/lib/supabase';
import type { RoleHint } from '@/types/database';
import type { PilotConfigFlag, PilotInvitation, PilotMetrics, PilotMode } from '@/types/pilot';

// Supabase's generated typegen union doesn't include the newest RPCs.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (supabase.rpc as any).bind(supabase);

function toBoolean(data: unknown): boolean {
  return data === true;
}

/** All pilot feature flags with fail-closed defaults applied server-side. */
export async function getPilotConfigFlags(): Promise<PilotConfigFlag[]> {
  const { data, error } = await rpc('get_pilot_config_bools');
  if (error) {
    throw error;
  }
  return ((data ?? []) as { key: string; value: boolean }[])
    .filter((row): row is { key: PilotConfigFlag['key']; value: boolean } =>
      [
        'REQUIRE_ID_VERIFICATION',
        'REQUIRE_DRIVER_VERIFICATION',
        'REQUIRE_VEHICLE_VERIFICATION',
        'REQUIRE_INSURANCE_VERIFICATION',
        'ENABLE_PAYMENTS',
        'ENABLE_CHAT',
        'ENABLE_PUBLIC_SIGNUP',
      ].includes(row.key),
    )
    .map((row) => ({ key: row.key, value: row.value === true }));
}

/** Server-side pilot membership check for a user (or the signed-in user). */
export async function isUserPilotAllowed(userId?: string): Promise<boolean> {
  try {
    const { data, error } = await rpc('is_user_pilot_allowed', {
      p_user_id: userId ?? null,
    });
    if (error) {
      if (userId) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('account_status')
          .eq('id', userId)
          .maybeSingle();
        return profile?.account_status === 'active';
      }
      return false;
    }
    return toBoolean(data);
  } catch {
    if (userId) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('account_status')
        .eq('id', userId)
        .maybeSingle();
      return profile?.account_status === 'active';
    }
    return false;
  }
}

/** Current pilot mode. */
export async function getPilotMode(): Promise<PilotMode> {
  const { data, error } = await rpc('get_pilot_mode');
  if (error) {
    throw error;
  }
  return data === 'allowlist' || data === 'open' || data === 'closed' ? data : 'closed';
}

/** Redeem an invitation code for the signed-in user. */
export async function redeemInvitation(code: string): Promise<void> {
  const { error } = await rpc('redeem_invitation', { p_code: code });
  if (error) {
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Admin-only
// ---------------------------------------------------------------------------

export type GenerateInvitationInput = {
  email?: string;
  phone?: string;
  roleHint?: RoleHint;
  cohort?: string;
  expiresAt?: string | null;
  maxUses?: number;
};

export async function generateInvitation(input: GenerateInvitationInput): Promise<PilotInvitation> {
  const { data, error } = await rpc('admin_generate_invitation', {
    p_email: input.email?.trim() || null,
    p_phone: input.phone?.trim() || null,
    p_role_hint: input.roleHint ?? 'rider',
    p_cohort: input.cohort?.trim() || null,
    p_expires_at: input.expiresAt ?? null,
    p_max_uses: input.maxUses ?? 1,
  });
  if (error) {
    throw error;
  }
  return mapInvitation(data as Record<string, unknown>);
}

export async function listInvitations(): Promise<PilotInvitation[]> {
  const { data, error } = await rpc('admin_list_invitations');
  if (error) {
    throw error;
  }
  return ((data ?? []) as Record<string, unknown>[]).map(mapInvitation);
}

export async function revokeInvitation(invitationId: string, reason?: string): Promise<void> {
  const { error } = await rpc('admin_revoke_invitation', {
    p_invitation_id: invitationId,
    p_reason: reason?.trim() || null,
  });
  if (error) {
    throw error;
  }
}

export async function approveUser(userId: string, reason?: string): Promise<void> {
  const { error } = await rpc('admin_approve_user', {
    p_user_id: userId,
    p_reason: reason?.trim() || null,
  });
  if (error) {
    throw error;
  }
}

export async function getPilotMetrics(): Promise<PilotMetrics> {
  const { data, error } = await rpc('admin_pilot_metrics');
  if (error) {
    throw error;
  }
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    pilotMode:
      raw.pilot_mode === 'allowlist' || raw.pilot_mode === 'open' || raw.pilot_mode === 'closed'
        ? raw.pilot_mode
        : 'closed',
    users: {
      total: num(raw.users, 'total'),
      invited: num(raw.users, 'invited'),
      active: num(raw.users, 'active'),
      suspended: num(raw.users, 'suspended'),
      banned: num(raw.users, 'banned'),
      admins: num(raw.users, 'admins'),
      drivers: num(raw.users, 'drivers'),
      riders: num(raw.users, 'riders'),
      joinedLast7d: num(raw.users, 'joined_last_7d'),
      signedInLast7d: num(raw.users, 'signed_in_last_7d'),
    },
    rides: {
      total: num(raw.rides, 'total'),
      active: num(raw.rides, 'active'),
      completed: num(raw.rides, 'completed'),
      cancelled: num(raw.rides, 'cancelled'),
      publishedLast7d: num(raw.rides, 'published_last_7d'),
    },
    rideRequests: {
      total: num(raw.ride_requests, 'total'),
      pending: num(raw.ride_requests, 'pending'),
      accepted: num(raw.ride_requests, 'accepted'),
      rejected: num(raw.ride_requests, 'rejected'),
      cancelled: num(raw.ride_requests, 'cancelled'),
      last7d: num(raw.ride_requests, 'last_7d'),
    },
    verifications: {
      identityPending: num(raw.verifications, 'identity_pending'),
      identityVerified: num(raw.verifications, 'identity_verified'),
      driverItemsPending: num(raw.verifications, 'driver_items_pending'),
      driverItemsVerified: num(raw.verifications, 'driver_items_verified'),
    },
    invitations: {
      total: num(raw.invitations, 'total'),
      pending: num(raw.invitations, 'pending'),
      used: num(raw.invitations, 'used'),
      revoked: num(raw.invitations, 'revoked'),
      expired: num(raw.invitations, 'expired'),
    },
  };
}

function num(section: unknown, key: string): number {
  const row = (section ?? {}) as Record<string, unknown>;
  const value = row[key];
  return typeof value === 'number' ? value : 0;
}

function mapInvitation(row: Record<string, unknown>): PilotInvitation {
  return {
    invitationId: row.invitation_id as string,
    code: row.code as string,
    email: (row.email as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    roleHint: (row.role_hint as PilotInvitation['roleHint']) ?? 'rider',
    cohort: (row.cohort as string | null) ?? null,
    status: (row.status as PilotInvitation['status']) ?? 'pending',
    maxUses: (row.max_uses as number) ?? 1,
    uses: (row.uses as number) ?? 0,
    createdByName: (row.created_by_name as string | null) ?? null,
    createdAt: row.created_at as string,
    expiresAt: (row.expires_at as string | null) ?? null,
    usedByUserId: (row.used_by_user_id as string | null) ?? null,
    usedByName: (row.used_by_name as string | null) ?? null,
    usedAt: (row.used_at as string | null) ?? null,
    revokedAt: (row.revoked_at as string | null) ?? null,
  };
}
