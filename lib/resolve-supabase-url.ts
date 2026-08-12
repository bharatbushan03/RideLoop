import Constants from 'expo-constants';
import { Platform } from 'react-native';

function parseHostFromUri(uri: string | undefined | null): string | null {
  if (!uri) {
    return null;
  }

  const match = uri.match(/^[a-z][a-z0-9+.-]*:\/\/([^:/]+)/i);
  return match?.[1] ?? null;
}

/** Dev machine LAN IP from Expo / Metro (not loopback). */
export function getDevMachineHost(): string | null {
  const fromHostUri = Constants.expoConfig?.hostUri?.split(':')[0];
  if (fromHostUri && fromHostUri !== 'localhost' && fromHostUri !== '127.0.0.1') {
    return fromHostUri;
  }

  const manifest = Constants.manifest as { hostUri?: string } | null;
  const fromManifest = manifest?.hostUri?.split(':')[0];
  if (fromManifest && fromManifest !== 'localhost' && fromManifest !== '127.0.0.1') {
    return fromManifest;
  }

  for (const uri of [Constants.linkingUri, Constants.experienceUrl]) {
    const host = parseHostFromUri(uri);
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return host;
    }
  }

  return null;
}

/**
 * On a physical device, 127.0.0.1 points at the phone — not the dev machine.
 * When Supabase is configured with loopback, rewrite to Metro's LAN host from Expo.
 */
export function resolveSupabaseUrl(configuredUrl: string): string {
  if (Platform.OS === 'web') {
    return configuredUrl;
  }

  const isLoopback =
    configuredUrl.includes('127.0.0.1') || configuredUrl.includes('localhost');

  if (!isLoopback) {
    return configuredUrl;
  }

  const devHost = getDevMachineHost();
  if (!devHost) {
    return configuredUrl;
  }

  return configuredUrl.replace('127.0.0.1', devHost).replace('localhost', devHost);
}
