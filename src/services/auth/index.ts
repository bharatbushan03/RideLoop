import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { trackEvent } from '@/services/analytics';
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
            options: { shouldCreateUser: true },
          }
        : { phone: normalizePhoneInput(contact), options: { shouldCreateUser: true } };

    const { error } = await supabase.auth.signInWithOtp(payload);
    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }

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
    // 1. Attempt profile completion via RPC
    const { error: rpcError } = await supabase.rpc('complete_pilot_profile', {
      p_full_name: trimmedName,
      p_phone: trimmedPhone,
      p_email: trimmedEmail,
      p_avatar_url: avatarUrl,
      p_role_hint: input.roleHint,
    });

    if (!rpcError) {
      return finishProfile(userId, input.organizationId, input.roleHint);
    }

    // 2. Direct upsert fallback if RPC fails
    const { error: upsertError } = await supabase.from('profiles').upsert(
      {
        id: userId,
        full_name: trimmedName,
        phone: trimmedPhone,
        email: trimmedEmail,
        avatar_url: avatarUrl,
        role_hint: input.roleHint,
        account_status: 'active',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );

    if (upsertError) {
      return { ok: false, error: mapSupabaseAuthError(upsertError) };
    }

    return finishProfile(userId, input.organizationId, input.roleHint);
  } catch (error) {
    // Attempt direct fallback even on exception
    try {
      const { error: fallbackError } = await supabase.from('profiles').upsert(
        {
          id: userId,
          full_name: trimmedName,
          phone: trimmedPhone,
          email: trimmedEmail,
          avatar_url: avatarUrl,
          role_hint: input.roleHint,
          account_status: 'active',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );

      if (!fallbackError) {
        return finishProfile(userId, input.organizationId, input.roleHint);
      }
    } catch {
      // Return original error
    }

    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}

async function finishProfile(
  userId: string,
  organizationId: string | null | undefined,
  roleHint: RoleHint,
): Promise<{ ok: true } | { ok: false; error: AuthError }> {
  if (organizationId) {
    const { error } = await supabase
      .from('profiles')
      .update({ organization_id: organizationId, updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }
  }
  trackEvent('signup_completed', { roleHint });
  return { ok: true };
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
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: input.fullName.trim(),
        phone: input.phone?.trim() || null,
        email: input.email?.trim() || null,
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
        role_hint: input.roleHint,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error) };
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapSupabaseAuthError(error) };
  }
}
