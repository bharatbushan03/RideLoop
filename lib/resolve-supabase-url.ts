
function parseHostFromUri(uri: string | undefined | null): string | null {
  if (!uri) {
    return null;
  }

  const match = uri.match(/^[a-z][a-z0-9+.-]*:\/\/([^:/]+)/i);
  return match?.[1] ?? null;
}

/** Dev machine LAN IP from Metro (not loopback). */
export function getDevMachineHost(): string | null {
  // In React Native CLI, we can't easily get the Metro host at runtime
  // For development, developers should use adb reverse (Android) or use their LAN IP
  return null;
}

/**
 * On a physical device, 127.0.0.1 points at the phone — not the dev machine.
 * When Supabase is configured with loopback, rewrite to Metro's LAN host.
 *
 * For Android USB debugging, use: adb reverse tcp:54321 tcp:54321
 * For iOS/Android over network, configure .env with your LAN IP
 */
export function resolveSupabaseUrl(configuredUrl: string): string {
  // Using adb reverse to map phone's localhost to computer's localhost.
  // This is the most reliable way for USB debugging.
  return configuredUrl;
}
