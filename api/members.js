import { randomBytes } from 'node:crypto';

import { joinUrl, sendInvitationEmail } from './mail.js';

const ROLE_HINTS = new Set(['rider', 'driver', 'both']);
const STAFF_ROLES = new Set(['user', 'moderator', 'admin']);

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function invitationCode() {
  return `RL-${randomBytes(4).toString('hex').toUpperCase()}`;
}

export function invitationStillOpen(row, now = new Date()) {
  if (!row || row.status !== 'pending') return false;
  if (row.expires_at && new Date(row.expires_at).getTime() <= now.getTime()) return false;
  return Number(row.uses || 0) < Number(row.max_uses || 1);
}

async function organizationOrThrow(supabase, organizationId) {
  const { data, error } = await supabase
    .from('organizations')
    .select('id, name')
    .eq('id', organizationId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function profileByEmail(supabase, email) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, account_status, organization_id')
    .ilike('email', email)
    .limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
}

/**
 * Admin-console login is invite-only. The auth endpoint must not create a new
 * Supabase user just because somebody knows the login URL; an existing profile
 * with an assigned platform or organization-admin role is required first.
 */
export async function adminLoginAllowed(supabase, email) {
  const profile = await profileByEmail(supabase, email);
  if (!profile || ['suspended', 'banned'].includes(profile.account_status)) {
    return false;
  }

  const { data: role, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', profile.id)
    .maybeSingle();
  if (error) throw error;
  return role?.role === 'admin' || role?.role === 'moderator';
}

async function authUserId(email) {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await fetch(
    `${url}/auth/v1/admin/users?page=1&per_page=20&filter=${encodeURIComponent(email)}`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  );
  if (!response.ok) return null;
  const payload = await response.json();
  const users = payload.users || payload || [];
  const match = (Array.isArray(users) ? users : []).find(
    (user) => String(user.email || '').toLowerCase() === email,
  );
  return match?.id ?? null;
}

async function saveProfile(supabase, userId, fields) {
  let lastError = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data, error } = await supabase
      .from('profiles')
      .update(fields)
      .eq('id', userId)
      .select(
        'id, full_name, email, phone, role_hint, account_status, organization_id, organization:organizations(name), user_role:user_roles(role)',
      )
      .maybeSingle();
    if (!error && data) return data;
    lastError = error;
    await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
  }
  if (lastError) throw lastError;
  throw new Error('Profile was not created for the new account.');
}

async function attachExisting(supabase, invitationId, userId, fields) {
  await supabase.from('pilot_invitations').delete().eq('id', invitationId);
  const { staffRole, ...profileFields } = fields;
  const profile = await saveProfile(supabase, userId, profileFields);
  await setStaffRole(supabase, userId, staffRole);
  return {
    status: 200,
    body: { alreadyRegistered: true, invitationRequired: false, emailSent: false, profile },
  };
}

async function setStaffRole(supabase, userId, role) {
  if (!role || role === 'user') return;
  const { error } = await supabase.from('user_roles').upsert({ user_id: userId, role });
  if (error) throw error;
}

export async function lookupInvitation(supabase, email) {
  const { data, error } = await supabase
    .from('pilot_invitations')
    .select('status, expires_at, uses, max_uses, email')
    .ilike('email', email)
    .eq('status', 'pending');
  if (error) throw error;
  return { invitationRequired: (data ?? []).some((row) => invitationStillOpen(row)) };
}

export async function redeemInvitation(supabase, email, code) {
  const normalizedCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (!validEmail(email) || !normalizedCode) {
    return { error: 'Email and invitation code are required.', status: 400 };
  }
  const { data: invite, error } = await supabase
    .from('pilot_invitations')
    .select('*')
    .eq('code', normalizedCode)
    .maybeSingle();
  if (error) throw error;
  if (!invite || !invitationStillOpen(invite)) {
    return { error: 'That invitation code is not valid.', status: 400 };
  }
  if (invite.email && invite.email.toLowerCase() !== email) {
    return { error: 'This code belongs to a different email.', status: 400 };
  }

  const linked = await supabase.auth.admin.generateLink({ type: 'magiclink', email });
  if (linked.error || !linked.data?.properties?.hashed_token) {
    return { error: linked.error?.message || 'Could not start the session.', status: 400 };
  }

  const userId = linked.data.user?.id || (await authUserId(email));
  const { error: updateError } = await supabase
    .from('pilot_invitations')
    .update({
      status: 'used',
      uses: Number(invite.uses || 0) + 1,
      used_at: new Date().toISOString(),
      used_by_user_id: userId,
    })
    .eq('id', invite.id);
  if (updateError) throw updateError;

  return {
    token_hash: linked.data.properties.hashed_token,
    type: linked.data.properties.verification_type || 'magiclink',
  };
}

export async function createMember(supabase, admin, body) {
  const name = typeof body?.full_name === 'string' ? body.full_name.trim() : '';
  const email = normalizeEmail(body?.email);
  const phone = typeof body?.phone === 'string' && body.phone.trim() ? body.phone.trim() : null;
  const roleHint = ROLE_HINTS.has(body?.role_hint) ? body.role_hint : 'rider';
  const staffRole = STAFF_ROLES.has(body?.staff_role) ? body.staff_role : 'user';
  const requestedOrg = typeof body?.organization_id === 'string' ? body.organization_id.trim() : '';
  const organizationId =
    staffRole === 'admin'
      ? null
      : admin.role === 'admin'
        ? requestedOrg
        : admin.organizationId;

  if (!name || !validEmail(email)) {
    return { error: 'Name and email are required.', status: 400 };
  }
  if (staffRole !== 'admin' && !organizationId) {
    return { error: 'Organization is required for members and organization admins.', status: 400 };
  }
  if (staffRole === 'admin' && admin.role !== 'admin') {
    return { error: 'Only a platform admin can create another platform admin.', status: 403 };
  }

  const organization =
    organizationId != null ? await organizationOrThrow(supabase, organizationId) : null;
  if (organizationId != null && !organization) {
    return { error: 'Organization not found.', status: 404 };
  }

  const existing = await profileByEmail(supabase, email);
  if (existing) {
    const profile = await saveProfile(supabase, existing.id, {
      full_name: name,
      phone,
      role_hint: roleHint,
      organization_id: organizationId,
    });
    await setStaffRole(supabase, existing.id, staffRole);
    return {
      status: 200,
      body: {
        alreadyRegistered: true,
        invitationRequired: false,
        emailSent: false,
        profile,
      },
    };
  }

  const code = invitationCode();
  const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const { data: invite, error: inviteError } = await supabase
    .from('pilot_invitations')
    .insert({
      code,
      email,
      role_hint: roleHint,
      max_uses: 1,
      created_by: admin.id,
      expires_at: expires,
    })
    .select('id, code')
    .single();
  if (inviteError) throw inviteError;

  const url = joinUrl(code, email);
  let userId = null;
  try {
    const mailed = await sendInvitationEmail({
      to: email,
      name,
      code,
      organizationName: organization?.name ?? 'RideLoop',
      url,
    });
    if (mailed) {
      const created = await supabase.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { full_name: name, account_status: 'invited', invitation_code: code },
      });
      if (created.error || !created.data.user) {
        const existingId = await authUserId(email);
        if (!existingId) throw new Error(created.error?.message || 'Could not create user.');
        return attachExisting(supabase, invite.id, existingId, {
          full_name: name,
          phone,
          role_hint: roleHint,
          organization_id: organizationId,
          staffRole,
        });
      }
      userId = created.data.user.id;
    } else {
      const invited = await supabase.auth.admin.inviteUserByEmail(email, {
        redirectTo: url,
        data: { full_name: name, account_status: 'invited', invitation_code: code },
      });
      if (invited.error || !invited.data.user) {
        const existingId = await authUserId(email);
        if (!existingId)
          throw new Error(invited.error?.message || 'Could not email the invitation.');
        return attachExisting(supabase, invite.id, existingId, {
          full_name: name,
          phone,
          role_hint: roleHint,
          organization_id: organizationId,
          staffRole,
        });
      }
      userId = invited.data.user.id;
    }

    const profile = await saveProfile(supabase, userId, {
      full_name: name,
      phone,
      role_hint: roleHint,
      organization_id: organizationId,
      account_status: 'invited',
    });
    await setStaffRole(supabase, userId, staffRole);
    return {
      status: 201,
      body: {
        alreadyRegistered: false,
        invitationRequired: true,
        emailSent: true,
        delivery: mailed ? 'smtp' : 'supabase',
        code,
        profile,
      },
    };
  } catch (err) {
    await supabase.from('pilot_invitations').delete().eq('id', invite.id);
    if (userId) await supabase.auth.admin.deleteUser(userId);
    return { error: err.message || 'Could not create the member.', status: 400 };
  }
}

export async function listInvitations(supabase, organizationId) {
  const { data, error } = await supabase
    .from('pilot_invitations')
    .select(
      'id, code, email, role_hint, status, uses, max_uses, created_by, created_at, expires_at, used_at',
    )
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  if (!organizationId) return data ?? [];
  const { data: members, error: memberError } = await supabase
    .from('profiles')
    .select('id, email')
    .eq('organization_id', organizationId);
  if (memberError) throw memberError;
  const ids = new Set((members ?? []).map((member) => member.id));
  const emails = new Set((members ?? []).map((member) => String(member.email || '').toLowerCase()));
  return (data ?? []).filter(
    (row) => ids.has(row.created_by) || emails.has(String(row.email || '').toLowerCase()),
  );
}
