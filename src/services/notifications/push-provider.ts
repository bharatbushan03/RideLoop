import { Linking, Platform } from 'react-native';
import PushNotification from 'react-native-push-notification';

/**
 * PushProvider — the notification vendor boundary.
 *
 * Everything the rest of the app needs from push is expressed here. Today it
 * is backed by react-native-push-notification (Expo Push / native APNs-FCM
 * token); swapping to Expo Notifications or Firebase Cloud Messaging later
 * only means writing a new implementation of this interface — nothing else
 * changes.
 */

export type PushPermissionStatus = 'granted' | 'denied' | 'undetermined';
export type PushPlatform = 'ios' | 'android';

export type PushTokenPayload = {
  token: string;
  platform: PushPlatform;
};

export interface PushProvider {
  /** Idempotent native setup (listeners + Android channel). Safe to call once at boot. */
  configure(): void;
  /** Prompts for notification permission. Resolves true when alerts are allowed. */
  requestPermission(): Promise<boolean>;
  getPermissionStatus(): Promise<PushPermissionStatus>;
  /** Most recent token received from the OS, or null if none yet. */
  getCachedToken(): string | null;
  /** Subscribe to token refresh events. Returns an unsubscribe function. */
  onTokenRefresh(callback: (token: string) => void): () => void;
  /** Deep-link to the OS notification settings for this app. */
  openSettings(): void;
}

const CHANNEL_ID = 'default';

export class RNPushNotificationProvider implements PushProvider {
  private lastToken: string | null = null;
  private configured = false;
  private tokenListeners = new Set<(_token: string) => void>();

  configure(): void {
    if (this.configured) {
      return;
    }
    this.configured = true;

    PushNotification.configure({
      onRegister: (registered) => {
        const token = registered.token;
        this.lastToken = token;
        this.tokenListeners.forEach((listener) => listener(token));
      },
      onNotification: (notification) => {
        // The OS decides whether a background notification can wake/open the
        // app. When the user explicitly taps one, hand the private ride id to
        // React Navigation through the existing greencommute deep-link scheme.
        const event = notification as unknown as {
          data?: { rideId?: unknown };
          userInteraction?: boolean;
        };
        const data = event.data;
        if (event.userInteraction && typeof data?.rideId === 'string') {
          void Linking.openURL(`greencommute://ride/${encodeURIComponent(data.rideId)}`);
        }
      },
      onRegistrationError: (error) => {
        console.warn('Push token registration failed:', error);
      },
      permissions: {
        alert: true,
        badge: true,
        sound: true,
      },
      popInitialNotification: false,
      requestPermissions: false,
    });

    if (Platform.OS === 'android') {
      PushNotification.createChannel(
        {
          channelId: CHANNEL_ID,
          channelName: 'GreenCommute updates',
          channelDescription: 'Ride requests, trip updates, and reminders',
          playSound: true,
          soundName: 'default',
          importance: 4,
          vibrate: true,
        },
        () => {
          // Idempotent on Android: false means the channel already exists.
        },
      );
    }
  }

  requestPermission(): Promise<boolean> {
    return new Promise((resolve) => {
      PushNotification.requestPermissions(
        { alert: true, badge: true, sound: true },
        (permissions) => resolve(Boolean(permissions.alert)),
      );
    });
  }

  getPermissionStatus(): Promise<PushPermissionStatus> {
    return new Promise((resolve) => {
      PushNotification.checkPermissions((permissions) => {
        const granted = Boolean(permissions.alert) || Boolean(permissions.sound);
        resolve(granted ? 'granted' : 'denied');
      });
    });
  }

  getCachedToken(): string | null {
    return this.lastToken;
  }

  onTokenRefresh(callback: (token: string) => void): () => void {
    this.tokenListeners.add(callback);
    const token = this.lastToken;
    if (token) {
      callback(token);
    }
    return () => {
      this.tokenListeners.delete(callback);
    };
  }

  openSettings(): void {
    void Linking.openSettings();
  }
}

let provider: PushProvider | null = null;

export function getPushProvider(): PushProvider {
  if (!provider) {
    provider = new RNPushNotificationProvider();
    provider.configure();
  }
  return provider;
}

/** Platform tag sent to the server so the drainer can shape messages. */
export function getPushPlatform(): PushPlatform {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}
