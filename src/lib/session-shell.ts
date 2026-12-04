import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Organization, Profile } from '@/types/database';

const STORAGE_KEY = 'greencommute:session-shell:v1';

export type SessionShell = {
  userId: string;
  profile: Profile;
  organization: Organization | null;
  pilotAccess: boolean | null;
};

export async function readSessionShell(userId: string): Promise<SessionShell | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const shell = JSON.parse(raw) as SessionShell;
    if (!shell || shell.userId !== userId || !shell.profile) return null;
    return shell;
  } catch {
    return null;
  }
}

export async function writeSessionShell(shell: SessionShell): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(shell));
  } catch {
    // Startup can continue without a stored shell.
  }
}

export async function clearSessionShell(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sign-out still clears the in-memory session.
  }
}
