import { supabase } from '@/lib/supabase';
import { secureStorage } from '@/lib/storage';
import {
  getPushPlatform,
  getPushProvider,
  type PushPermissionStatus,
  type PushTokenPayload,
} from './push-provider';

/**
 * Push registration orchestration.
 *
 * Flow:
 *   1. ask the OS for permission (silently skip when already denied)
 *   2. collect the device token (cached natively, persisted securely via
 *      Keychain so a cold start can re-register before the OS re-emits it)
 *   3. upsert the token server-side through register_push_token() — the only
 *      write path to push_tokens; clients have no direct table access
 *
 * Every step degrades gracefully: denial, missing token, or a server error
 * leaves the app fully functional (in-app notifications still work).
 */

const TOKEN_STORAGE_KEY = 'greencommute.push.device-token';

export async function getPushPermissionStatus(): Promise<PushPermissionStatus> {
  return getPushProvider().getPermissionStatus();
}

export async function requestPushPermission(): Promise<boolean> {
  return getPushProvider().requestPermission();
}

export async function openNotificationSettings(): Promise<void> {
  getPushProvider().openSettings();
}

/**
 * Returns the device token (without syncing) when notifications are permitted.
 * Resolves null when permission is denied or no token is available yet.
 */
export async function registerForPushNotificationsAsync(): Promise<PushTokenPayload | null> {
  const provider = getPushProvider();

  const status = await provider.getPermissionStatus();
  if (status === 'denied') {
    return null;
  }
  if (status === 'undetermined') {
    const granted = await provider.requestPermission();
    if (!granted) {
      return null;
    }
  }

  const token = provider.getCachedToken() ?? (await secureStorage.getItem(TOKEN_STORAGE_KEY));
  if (!token) {
    return null;
  }

  return { token, platform: getPushPlatform() };
}

/**
 * Registers the device token with the server. Idempotent (upsert by token).
 * Returns the synced token, or null when permission was denied / unavailable.
 */
export async function syncPushTokenWithServer(): Promise<PushTokenPayload | null> {
  const payload = await registerForPushNotificationsAsync();
  if (!payload) {
    return null;
  }

  const { error } = await supabase.rpc('register_push_token', {
    p_token: payload.token,
    p_platform: payload.platform,
  });
  if (error) {
    console.warn('Could not register push token:', error.message);
    return null;
  }

  await secureStorage.setItem(TOKEN_STORAGE_KEY, payload.token);
  return payload;
}

/**
 * Soft-revokes the device token server-side and clears the local copy.
 * Safe to call when permission is revoked or the user signs out.
 */
export async function unregisterPushToken(): Promise<void> {
  const token = await secureStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) {
    return;
  }

  const { error } = await supabase.rpc('unregister_push_token', { p_token: token });
  if (error) {
    console.warn('Could not unregister push token:', error.message);
    return;
  }

  await secureStorage.removeItem(TOKEN_STORAGE_KEY);
}

/**
 * Keeps the server token in sync when the OS issues a new one.
 * Returns an unsubscribe function. Call once at boot while signed in.
 */
export function subscribeToPushTokenRefresh(onSync: () => void): () => void {
  return getPushProvider().onTokenRefresh((token) => {
    void secureStorage.setItem(TOKEN_STORAGE_KEY, token).then(() => onSync());
  });
}
