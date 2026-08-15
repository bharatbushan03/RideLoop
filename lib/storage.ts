import { Platform } from 'react-native';
import * as Keychain from 'react-native-keychain';

/**
 * Secure storage for sensitive session data.
 * Uses react-native-keychain on native; falls back to in-memory on web for pilot tooling.
 */

const memoryStore = new Map<string, string>();

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryStore.set(key, value);
    return;
  }
  await Keychain.setGenericPassword(key, value, { service: key });
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return memoryStore.get(key) ?? null;
  }
  const credentials = await Keychain.getGenericPassword({ service: key });
  return credentials ? credentials.password : null;
}

async function removeItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryStore.delete(key);
    return;
  }
  await Keychain.resetGenericPassword({ service: key });
}

export const secureStorage = {
  setItem,
  getItem,
  removeItem,
};

/** Supabase-compatible auth storage adapter backed by Keychain. */
export const supabaseSecureStorage = {
  getItem,
  setItem,
  removeItem,
};
