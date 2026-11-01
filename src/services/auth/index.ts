import { apiJson } from '@/lib/api';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { trackEvent } from '@/services/analytics';
import type { RoleHint } from '@/types/database';
import { mapSupabaseAuthError, type AuthError } from '@/utils/auth-errors';
import { isValidEmail, isValidPhone, normalizePhoneInput } from '@/utils/phone';
import type { Provider } from '@supabase/supabase-js';

export type AuthChannel = 'email' | 'phone';

/** Deep link the Supabase Auth server redirects to after email/OAuth auth. */
export const OAUTH_CALLBACK_URL = 'greencommute://auth/callback';

export type SendOtpResult = { ok: true } | { ok: false; error: AuthError };
export type VerifyOtpResult = { ok: true } | { ok: false; error: AuthError };
export type OAuthStartResult = { ok: true; url: string } | { ok: false; error: AuthError };
export type OAuthCompleteResult = { ok: true } | { ok: false; error: AuthError };

type VerifyOtpResponse = {
  session?: {
    access_token?: string;
    refresh_token?: string;
  } | null;
  access_token?: string;
  refresh_token?: string;
};

export type CompleteProfileInput = {
  fullName: string;
  phone?: string;
  email?: string;
  avatarUri?: string | null;
  roleHint: RoleHint;
  organizationId?: string | null;
};

export type UpdateProfileInput = Omit<CompleteProfileInput, 'avatarUri'> & {
  avatarUri?: string;
};

function ensureConfigured(): AuthError | null {
  if (!env.isConfigured) {
    return {
      code: 'not_configured',
      message: 'Supabase is not configured. Update .env with your project keys.',
    };
  }
  return null;
}

export function validateContact(channel: AuthChannel, contact: string): AuthError | null {
  const trimmed = contact.trim();
  if (!trimmed) {
    return { code: 'invalid_contact', message: 'Enter your phone number or email.' };
  }

  if (channel === 'email' && !isValidEmail(trimmed)) {
    return { code: 'invalid_contact', message: 'Enter a valid email address.' };
  }

  if (channel === 'phone' && !isValidPhone(trimmed)) {
    return { code: 'invalid_contact', message: 'Enter a valid phone number with country code.' };
  }

  return null;
}

const MIN_PASSWORD_LENGTH = 8;

export function validatePassword(password: string): AuthError | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      code: 'invalid_credentials',
      message: `Choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  return null;
}

export async function signInWithInvitation(
  email: string,
  code: string,
  password: string,
): Promise<VerifyOtpResult> {
  const configError = ensureConfigured();
  if (configError) {
    return { ok: false, error: configError };
  }

  const trimmedEmail = email.trim();
  const trimmedCode = code.trim();
  if (!isValidEmail(trimmedEmail)) {
    return {
      ok: false,
      error: { code: 'invalid_contact', message: 'Enter the invited email address.' },
    };
  }
  if (trimmedCode.length < 4) {
    return {
      ok: false,
      error: { code: 'invalid_otp', message: 'Enter the invitation code from your email.' },
    };
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    return { ok: false, error: passwordError };
  }

  try {
    const response = await apiJson<{ token_hash?: string; type?: string }>('/api/auth/redeem', {
      method: 'POST',
      body: JSON.stringify({ email: trimmedEmail, code: trimmedCode }),
    });
    if (!response.token_hash) {
      return {
        ok: false,
        error: { code: 'unknown', message: 'That invitation could not be verified.' },
      };
    }

    const { error } = await supabase.auth.verifyOtp({
      token_hash: response.token_hash,
      type: response.type === 'email' ? 'email' : 'magiclink',
    });
    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }

    const { error: passwordUpdateError } = await supabase.auth.updateUser({ password });
    if (passwordUpdateError) {
      await supabase.auth.signOut();
      return { ok: false, error: mapSupabaseAuthError(passwordUpdateError) };
    }

    trackEvent('signup_started', { channel: 'email' });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

/** Returning members sign in with the password they chose when they joined. */
export async function signInWithPassword(
  email: string,
  password: string,
): Promise<VerifyOtpResult> {
  const configError = ensureConfigured();
  if (configError) {
    return { ok: false, error: configError };
  }

  const trimmedEmail = email.trim();
  if (!isValidEmail(trimmedEmail)) {
    return {
      ok: false,
      error: { code: 'invalid_contact', message: 'Enter a valid email address.' },
    };
  }
  if (!password) {
    return {
      ok: false,
      error: { code: 'invalid_credentials', message: 'Enter your password.' },
    };
  }

  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });
    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

export async function sendOtp(channel: AuthChannel, contact: string): Promise<SendOtpResult> {
  const configError = ensureConfigured();
  if (configError) {
    return { ok: false, error: configError };
  }

  const validationError = validateContact(channel, contact);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  try {
    await apiJson('/api/auth/otp', {
      method: 'POST',
      body: JSON.stringify({
        channel,
        contact: channel === 'email' ? contact.trim() : normalizePhoneInput(contact),
      }),
    });

    trackEvent('signup_started', { channel });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

export async function verifyOtp(
  channel: AuthChannel,
  contact: string,
  token: string,
): Promise<VerifyOtpResult> {
  const configError = ensureConfigured();
  if (configError) {
    return { ok: false, error: configError };
  }

  const code = token.trim();
  if (code.length < 4) {
    return { ok: false, error: { code: 'invalid_otp', message: 'Enter the verification code.' } };
  }

  try {
    const response = await apiJson<VerifyOtpResponse>('/api/auth/verify', {
      method: 'POST',
      body: JSON.stringify({
        channel,
        contact: channel === 'email' ? contact.trim() : normalizePhoneInput(contact),
        token: code,
      }),
    });

    const accessToken = response.session?.access_token ?? response.access_token;
    const refreshToken = response.session?.refresh_token ?? response.refresh_token;
    if (!accessToken || !refreshToken) {
      return {
        ok: false,
        error: {
          code: 'unknown',
          message: 'Verification succeeded, but no session was returned. Please try again.',
        },
      };
    }

    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

/**
 * Starts an OAuth (e.g. Google) sign-in. Returns the authorization URL that
 * must be opened in a browser; Supabase redirects back to `OAUTH_CALLBACK_URL`
 * with a code, which `completeOAuthSignIn` exchanges for a session.
 *
 * OAuth intentionally remains on Supabase because native callback handling
 * depends on Supabase's PKCE exchange and the greencommute:// callback URL.
 */
export async function startOAuthSignIn(provider: Provider): Promise<OAuthStartResult> {
  const configError = ensureConfigured();
  if (configError) {
    return { ok: false, error: configError };
  }

  try {
    const options =
      provider === 'google'
        ? { access_type: 'offline' as const, prompt: 'consent' as const }
        : undefined;

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: OAUTH_CALLBACK_URL,
        skipBrowserRedirect: true,
        queryParams: options,
      },
    });

    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }

    return { ok: true, url: data.url };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

function parseOAuthCallback(callbackUrl: string): { code: string; flowId: string | null } {
  const maybeUrl =
    /^https?:\/\//i.test(callbackUrl) || /^\w+:\/\//i.test(callbackUrl)
      ? new URL(callbackUrl)
      : null;

  if (maybeUrl) {
    const code = maybeUrl.searchParams.get('code');
    const flowId = maybeUrl.searchParams.get('sb_flow_id');

    if (code) {
      return { code, flowId: flowId ?? null };
    }
  }

  return { code: callbackUrl, flowId: null };
}

/** Exchanges the PKCE code or implicit tokens from `OAUTH_CALLBACK_URL` for a session. */
export async function completeOAuthSignIn(callbackUrl: string): Promise<OAuthCompleteResult> {
  try {
    if (callbackUrl.includes('#')) {
      const hashIndex = callbackUrl.indexOf('#');
      const hash = callbackUrl.substring(hashIndex + 1);
      const params = new URLSearchParams(hash);
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error) };
        }
        return { ok: true };
      }
    }

    const { code, flowId } = parseOAuthCallback(callbackUrl);

    const { error } = flowId
      ? await supabase.auth.exchangeCodeForSession(code, { flowId })
      : await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

export async function signOut(): Promise<{ ok: true } | { ok: false; error: AuthError }> {
  try {
    const { error } = await supabase.auth.signOut({ scope: 'global' });
    if (error) {
      // Drop the device session even if the server revoke fails, so the app
      // can leave the signed-in screens and open sign-in.
      const local = await supabase.auth.signOut({ scope: 'local' });
      if (local.error) {
        return { ok: false, error: mapSupabaseAuthError(local.error) };
      }
    }

    return { ok: true };
  } catch (error) {
    try {
      const local = await supabase.auth.signOut({ scope: 'local' });
      if (!local.error) {
        return { ok: true };
      }
    } catch {
      // Fall through to the original error.
    }
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

async function uploadAvatar(userId: string, uri: string): Promise<string | null> {
  try {
    const ext = uri.split('.').pop()?.split('?')[0]?.toLowerCase() ?? 'jpg';
    const path = `${userId}/avatar.${ext}`;
    const contentType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

    const response = await fetch(uri);
    const arrayBuffer = await response.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, arrayBuffer, {
        contentType,
        upsert: true,
      });

    if (uploadError) {
      console.warn('Avatar upload failed:', uploadError.message);
      return null;
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    return data.publicUrl;
  } catch (err) {
    console.warn('Avatar upload exception:', err);
    return null;
  }
}

export async function completeProfile(
  userId: string,
  input: CompleteProfileInput,
): Promise<{ ok: true } | { ok: false; error: AuthError }> {
  const configError = ensureConfigured();
  if (configError) {
    return { ok: false, error: configError };
  }

  let avatarUrl: string | null = null;
  if (input.avatarUri) {
    avatarUrl = await uploadAvatar(userId, input.avatarUri);
  }

  const trimmedName = input.fullName.trim();
  const trimmedPhone = input.phone?.trim() ?? null;
  const trimmedEmail = input.email?.trim() ?? null;

  try {
    await apiJson('/api/mobile/profile', {
      method: 'POST',
      body: JSON.stringify({
        fullName: trimmedName,
        phone: trimmedPhone,
        email: trimmedEmail,
        avatarUrl,
        roleHint: input.roleHint,
        organizationId: input.organizationId ?? null,
      }),
    });

    trackEvent('signup_completed', { roleHint: input.roleHint });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<{ ok: true } | { ok: false; error: AuthError }> {
  const configError = ensureConfigured();
  if (configError) {
    return { ok: false, error: configError };
  }

  try {
    const avatarUrl = input.avatarUri ? await uploadAvatar(userId, input.avatarUri) : undefined;
    // The mobile API currently exposes profile writes as an idempotent POST.
    await apiJson('/api/mobile/profile', {
      method: 'POST',
      body: JSON.stringify({
        fullName: input.fullName.trim(),
        phone: input.phone?.trim() || null,
        email: input.email?.trim() || null,
        avatarUrl: avatarUrl ?? null,
        roleHint: input.roleHint,
        ...(input.organizationId ? { organizationId: input.organizationId } : {}),
      }),
    });

    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

export async function saveNativeLanguage(
  nativeLanguage: string,
): Promise<{ ok: true } | { ok: false; error: AuthError }> {
  const configError = ensureConfigured();
  if (configError) {
    return { ok: false, error: configError };
  }

  try {
    await apiJson('/api/mobile/profile/native-language', {
      method: 'POST',
      body: JSON.stringify({ nativeLanguage }),
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}
