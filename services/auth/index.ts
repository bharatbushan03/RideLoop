import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import type { RoleHint } from '@/types/database';
import { mapSupabaseAuthError, type AuthError } from '@/utils/auth-errors';
import { isValidEmail, isValidPhone, normalizePhoneInput } from '@/utils/phone';
import type { Provider } from '@supabase/supabase-js';

export type AuthChannel = 'email' | 'phone';

/** Deep link the Supabase Auth server redirects to after email/OAuth auth. */
export const OAUTH_CALLBACK_URL = 'rideloop://auth/callback';

export type SendOtpResult = { ok: true } | { ok: false; error: AuthError };
export type VerifyOtpResult = { ok: true } | { ok: false; error: AuthError };
export type OAuthStartResult = { ok: true; url: string } | { ok: false; error: AuthError };
export type OAuthCompleteResult = { ok: true } | { ok: false; error: AuthError };

export type CompleteProfileInput = {
  fullName: string;
  phone?: string;
  email?: string;
  avatarUri?: string | null;
  roleHint: RoleHint;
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
    const payload =
      channel === 'email'
        ? {
            email: contact.trim(),
            options: { emailRedirectTo: OAUTH_CALLBACK_URL, shouldCreateUser: true },
          }
        : { phone: normalizePhoneInput(contact), options: { shouldCreateUser: true } };

    const { error } = await supabase.auth.signInWithOtp(payload);
    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }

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
    const payload =
      channel === 'email'
        ? { email: contact.trim(), token: code, type: 'email' as const }
        : {
            phone: normalizePhoneInput(contact),
            token: code,
            type: 'sms' as const,
          };

    const { error } = await supabase.auth.verifyOtp(payload);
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

/** Exchanges the PKCE code from `OAUTH_CALLBACK_URL` for a session. */
export async function completeOAuthSignIn(callbackUrl: string): Promise<OAuthCompleteResult> {
  try {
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
    const { error } = await supabase.auth.signOut();
    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }
    return { ok: true };
  } catch (error) {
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
      console.warn('Avatar upload failed');
      return null;
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    return data.publicUrl;
  } catch {
    console.warn('Avatar upload failed');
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

  try {
    const { error } = await supabase.rpc('complete_pilot_profile', {
      p_full_name: input.fullName.trim(),
      p_phone: input.phone?.trim() ?? null,
      p_email: input.email?.trim() ?? null,
      p_avatar_url: avatarUrl,
      p_role_hint: input.roleHint,
    });

    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}
