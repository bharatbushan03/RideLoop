import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { orgAdminRegisterUrl, sendInvitationEmail, sendOrgAdminSetupEmail } from './mail.js';
import { escapeIlike, safeClientMessage } from './security.js';

const ROLE_HINTS = new Set(['rider', 'driver', 'both']);
const STAFF_ROLES = new Set(['user', 'moderator', 'admin']);
export const MAX_BULK_MEMBERS = 100;

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function normalizeBulkMembers(members) {
  if (!Array.isArray(members)) {
    return { error: 'Members must be an array.', status: 400 };
  }
  if (members.length === 0) {
    return { error: 'Add at least one member to invite.', status: 400 };
  }
  if (members.length > MAX_BULK_MEMBERS) {
    return {
      error: `You can invite up to ${MAX_BULK_MEMBERS} members at a time.`,
      status: 400,
    };
  }

  const emailCounts = new Map();
  for (const member of members) {
    const email = normalizeEmail(member?.email);
    emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
  }

  const rows = members.map((member, index) => {
    const name = typeof member?.full_name === 'string' ? member.full_name.trim() : '';
    const email = normalizeEmail(member?.email);
    const phone = typeof member?.phone === 'string' ? member.phone.trim() : '';
    const rawRoleHint = typeof member?.role_hint === 'string' ? member.role_hint.trim() : '';
    const roleHint = rawRoleHint || 'rider';
    const errors = [];

    if (!name) errors.push('Name is required.');
    if (!validEmail(email)) errors.push('A valid email is required.');
    if (!validPhone(phone)) errors.push('A valid mobile number is required.');
    if (!ROLE_HINTS.has(roleHint)) errors.push('Role must be rider, driver, or both.');
    if (email && emailCounts.get(email) > 1)
      errors.push('Email appears more than once in this batch.');

    return {
      row: index + 1,
      full_name: name,
      email,
      phone,
      role_hint: roleHint,
      errors,
    };
  });

  return { rows, invalidRows: rows.filter((row) => row.errors.length > 0) };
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
    .ilike('email', escapeIlike(email))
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
    .ilike('email', escapeIlike(email))
    .eq('status', 'pending');
  if (error) throw error;
  return { invitationRequired: (data ?? []).some((row) => invitationStillOpen(row)) };
}

/**
 * A code can start a session only on a still-open invite. Used codes are not a
 * second password. An unbound code cannot take over an account that already exists.
 */
export function assessInvitationRedeem(invite, email, existingProfile) {
  const invalid = { ok: false, error: 'That invitation code is not valid.', status: 400 };
  if (!invite || invite.status === 'revoked' || invite.status === 'expired') return invalid;
  if (invite.email && invite.email.toLowerCase() !== email) return invalid;
  if (!invitationStillOpen(invite)) return invalid;
  if (!invite.email && existingProfile) return invalid;
  if (existingProfile && ['suspended', 'banned'].includes(existingProfile.account_status)) {
    return { ok: false, error: 'This account cannot sign in.', status: 403 };
  }
  return { ok: true };
}

export async function redeemInvitation(supabase, email, code) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (!validEmail(normalizedEmail) || !normalizedCode) {
    return { error: 'Email and invitation code are required.', status: 400 };
  }
  const { data: invite, error } = await supabase
    .from('pilot_invitations')
    .select('*')
    .eq('code', normalizedCode)
    .maybeSingle();
  if (error) throw error;

  const profile = await profileByEmail(supabase, normalizedEmail);
  const decision = assessInvitationRedeem(invite, normalizedEmail, profile);
  if (!decision.ok) return { error: decision.error, status: decision.status };

  const previousUses = Number(invite.uses || 0);
  const nextUses = previousUses + 1;
  const maxUses = Number(invite.max_uses || 1);
  const { data: consumed, error: updateError } = await supabase
    .from('pilot_invitations')
    .update({
      status: nextUses >= maxUses ? 'used' : 'pending',
      uses: nextUses,
      used_at: new Date().toISOString(),
      used_by_user_id: profile?.id ?? null,
    })
    .eq('id', invite.id)
    .eq('status', 'pending')
    .eq('uses', previousUses)
    .select('id')
    .maybeSingle();
  if (updateError) throw updateError;
  if (!consumed) {
    return { error: 'That invitation code is not valid.', status: 400 };
  }

  const linked = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email: normalizedEmail,
  });
  if (linked.error || !linked.data?.properties?.hashed_token) {
    await supabase
      .from('pilot_invitations')
      .update({
        status: 'pending',
        uses: previousUses,
        used_at: null,
        used_by_user_id: null,
      })
      .eq('id', invite.id);
    return { error: 'Could not start the session.', status: 400 };
  }

  const userId = linked.data.user?.id || profile?.id || (await authUserId(normalizedEmail));
  if (userId && userId !== profile?.id) {
    await supabase
      .from('pilot_invitations')
      .update({ used_by_user_id: userId })
      .eq('id', invite.id);
  }

  if (userId) {
    const { error: activateError } = await supabase
      .from('profiles')
      .update({ account_status: 'active' })
      .eq('id', userId)
      .eq('account_status', 'invited');
    if (activateError) throw activateError;
  }

  return {
    token_hash: linked.data.properties.hashed_token,
    type: linked.data.properties.verification_type || 'magiclink',
  };
}

function passwordSetupHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function passwordSetupMatches(storedHash, token) {
  if (typeof storedHash !== 'string' || !storedHash || typeof token !== 'string' || !token) {
    return false;
  }
  const actual = passwordSetupHash(token);
  const left = Buffer.from(storedHash);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function createOrgAdmin(supabase, fields) {
  const { name, email, phone, roleHint, organizationId, organizationName } = fields;
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const setupMetadata = {
    password_setup_hash: passwordSetupHash(token),
    password_setup_expires: expires,
  };

  const created = await supabase.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: setupMetadata,
    user_metadata: {
      full_name: name,
      phone,
      account_status: 'invited',
    },
  });

  const createdThisCall = Boolean(created.data?.user?.id);
  let userId = created.data?.user?.id ?? (await authUserId(email));
  if (!userId) {
    return {
      error: created.error?.message || 'Could not create the organization admin.',
      status: 400,
    };
  }

  try {
    const { error: tokenError } = await supabase.auth.admin.updateUserById(userId, {
      app_metadata: setupMetadata,
    });
    if (tokenError) {
      throw new Error(tokenError.message || 'Could not create the registration link.');
    }
    const profile = await saveProfile(supabase, userId, {
      full_name: name,
      phone,
      role_hint: roleHint,
      organization_id: organizationId,
      account_status: 'invited',
    });
    await setStaffRole(supabase, userId, 'moderator');
    const setupUrl = orgAdminRegisterUrl(email, token);
    let emailSent = false;
    try {
      emailSent = await sendOrgAdminSetupEmail({
        to: email,
        name,
        organizationName,
        setupUrl,
      });
    } catch (mailError) {
      console.error(mailError);
      emailSent = false;
    }
    return {
      status: 201,
      body: {
        alreadyRegistered: false,
        invitationRequired: false,
        emailSent,
        setupUrl,
        profile,
      },
    };
  } catch (err) {
    if (createdThisCall) await supabase.auth.admin.deleteUser(userId);
    return { error: safeClientMessage(err.message), status: 400 };
  }
}

/**
 * Sets the organization admin password from a one-time registration link.
 * The token is cleared so the same URL cannot be used again.
 */
export async function completeOrgAdminPassword(supabase, email, token, password) {
  const normalized = normalizeEmail(email);
  if (!validEmail(normalized) || typeof token !== 'string' || token.length < 20) {
    return { error: 'This registration link is not valid.', status: 400 };
  }
  if (typeof password !== 'string' || password.length < 8) {
    return { error: 'Choose a password of at least 8 characters.', status: 400 };
  }

  const userId = await authUserId(normalized);
  if (!userId) return { error: 'This registration link is not valid.', status: 400 };

  const { data, error } = await supabase.auth.admin.getUserById(userId);
  if (error || !data?.user) return { error: 'This registration link is not valid.', status: 400 };

  const metadata = data.user.app_metadata || {};
  const expiresAt = Date.parse(metadata.password_setup_expires || '');
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return {
      error: 'This registration link has expired. Ask a platform admin for a new one.',
      status: 400,
    };
  }
  if (!passwordSetupMatches(metadata.password_setup_hash, token)) {
    return { error: 'This registration link is not valid.', status: 400 };
  }

  const { data: role, error: roleError } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();
  if (roleError) throw roleError;
  if (role?.role !== 'moderator') {
    return { error: 'This registration link is not valid.', status: 400 };
  }

  const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
    password,
    app_metadata: {
      ...metadata,
      password_setup_hash: '',
      password_setup_expires: '',
    },
  });
  if (updateError) return { error: 'Could not save the password.', status: 400 };

  const { error: activateError } = await supabase
    .from('profiles')
    .update({ account_status: 'active' })
    .eq('id', userId)
    .eq('account_status', 'invited');
  if (activateError) throw activateError;

  return { ok: true, email: normalized };
}

export async function createMember(supabase, admin, body) {
  const name = typeof body?.full_name === 'string' ? body.full_name.trim() : '';
  const email = normalizeEmail(body?.email);
  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  const roleHint = ROLE_HINTS.has(body?.role_hint) ? body.role_hint : 'rider';
  const staffRole = STAFF_ROLES.has(body?.staff_role) ? body.staff_role : 'user';
  const requestedOrg = typeof body?.organization_id === 'string' ? body.organization_id.trim() : '';
  const organizationId =
    staffRole === 'admin' ? null : admin.role === 'admin' ? requestedOrg : admin.organizationId;

  if (!name || !validEmail(email) || !validPhone(phone)) {
    return { error: 'Name, a valid mobile number, and email are required.', status: 400 };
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

  if (staffRole === 'moderator') {
    const existingAdmin = await profileByEmail(supabase, email);
    if (existingAdmin) {
      const profile = await saveProfile(supabase, existingAdmin.id, {
        full_name: name,
        phone,
        role_hint: roleHint,
        organization_id: organizationId,
      });
      await setStaffRole(supabase, existingAdmin.id, staffRole);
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
    return createOrgAdmin(supabase, {
      name,
      email,
      phone,
      roleHint,
      organizationId,
      organizationName: organization?.name ?? 'GreenCommute',
    });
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

  const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  let invite = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = invitationCode();
    const { data, error: inviteError } = await supabase
      .from('pilot_invitations')
      .insert({
        code,
        email,
        phone,
        role_hint: roleHint,
        max_uses: 1,
        created_by: admin.id,
        expires_at: expires,
      })
      .select('id, code')
      .single();
    if (!inviteError && data) {
      invite = data;
      break;
    }
    const duplicate =
      inviteError?.code === '23505' || /duplicate|unique/i.test(inviteError?.message || '');
    if (!duplicate) throw inviteError;
  }
  if (!invite) {
    return { error: 'Could not create a unique invitation code.', status: 500 };
  }

  let userId = null;
  try {
    const created = await supabase.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: {
        full_name: name,
        phone,
        account_status: 'invited',
        invitation_code: invite.code,
      },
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

    const profile = await saveProfile(supabase, userId, {
      full_name: name,
      phone,
      role_hint: roleHint,
      organization_id: organizationId,
      account_status: 'invited',
    });
    await setStaffRole(supabase, userId, staffRole);

    const mailed = await sendInvitationEmail({
      to: email,
      name,
      code: invite.code,
      organizationName: organization?.name ?? 'GreenCommute',
      phone,
    });
    if (!mailed) {
      throw new Error('Invitation email could not be sent. Configure SMTP and try again.');
    }

    return {
      status: 201,
      body: {
        alreadyRegistered: false,
        invitationRequired: true,
        emailSent: true,
        delivery: 'smtp',
        code: invite.code,
        profile,
      },
    };
  } catch (err) {
    await supabase.from('pilot_invitations').delete().eq('id', invite.id);
    if (userId) await supabase.auth.admin.deleteUser(userId);
    return { error: safeClientMessage(err.message), status: 400 };
  }
}

export async function createMembersBulk(supabase, admin, body) {
  const validation = normalizeBulkMembers(body?.members);
  if (validation.error) return validation;
  if (validation.invalidRows.length > 0) {
    return {
      error: 'Fix the highlighted rows before sending invitations.',
      status: 400,
      details: validation.invalidRows,
    };
  }

  const requestedOrg = typeof body?.organization_id === 'string' ? body.organization_id.trim() : '';
  const organizationId = admin.role === 'admin' ? requestedOrg : admin.organizationId;
  if (!organizationId) {
    return { error: 'Organization is required for bulk member invitations.', status: 400 };
  }
  if (admin.role !== 'admin' && requestedOrg && requestedOrg !== admin.organizationId) {
    return { error: 'You can only invite members to your organization.', status: 403 };
  }

  const organization = await organizationOrThrow(supabase, organizationId);
  if (!organization) return { error: 'Organization not found.', status: 404 };

  const results = [];
  for (const row of validation.rows) {
    try {
      const result = await createMember(supabase, admin, {
        full_name: row.full_name,
        email: row.email,
        phone: row.phone,
        role_hint: row.role_hint,
        staff_role: 'user',
        organization_id: organizationId,
      });
      if (result.error) {
        results.push({
          row: row.row,
          full_name: row.full_name,
          email: row.email,
          status: 'failed',
          message: result.error,
        });
      } else if (result.body?.alreadyRegistered) {
        results.push({
          row: row.row,
          full_name: row.full_name,
          email: row.email,
          status: 'alreadyRegistered',
          message: 'User already exists.',
        });
      } else {
        results.push({
          row: row.row,
          full_name: row.full_name,
          email: row.email,
          status: 'invited',
          message: 'Invitation email sent.',
        });
      }
    } catch (error) {
      results.push({
        row: row.row,
        full_name: row.full_name,
        email: row.email,
        status: 'failed',
        message: safeClientMessage(error instanceof Error ? error.message : ''),
      });
    }
  }

  return {
    status: 200,
    body: {
      organization_id: organizationId,
      total: results.length,
      invited: results.filter((row) => row.status === 'invited').length,
      alreadyRegistered: results.filter((row) => row.status === 'alreadyRegistered').length,
      failed: results.filter((row) => row.status === 'failed').length,
      results,
    },
  };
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
