import { Platform } from 'react-native';
import PushNotification from 'react-native-push-notification';

/**
 * Push Notifications helpers for the closed pilot using react-native-push-notification.
 * Matching alerts will plug in later — this only sets up permission + token plumbing.
 */

// Configure push notifications
PushNotification.configure({
  onRegister: function (token) {
    console.log('TOKEN:', token);
  },
  onNotification: function (notification) {
    console.log('NOTIFICATION:', notification);
  },
  permissions: {
    alert: true,
    badge: true,
    sound: true,
  },
  popInitialNotification: true,
  requestPermissions: Platform.OS === 'ios',
});

// Create default channel for Android
if (Platform.OS === 'android') {
  PushNotification.createChannel(
    {
      channelId: 'default',
      channelName: 'Default Channel',
      channelDescription: 'Default notification channel',
      playSound: false,
      soundName: 'default',
      importance: 4,
      vibrate: true,
    },
    (created) => console.log(`Channel created: ${created}`),
  );
}

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  return new Promise((resolve) => {
    PushNotification.configure({
      onRegister: function (token) {
        resolve(token.token);
      },
      onNotification: function (notification) {
        console.log('NOTIFICATION:', notification);
      },
      permissions: {
        alert: true,
        badge: true,
        sound: true,
      },
      popInitialNotification: true,
      requestPermissions: true,
    });

    // If no token after 5 seconds, resolve with null
    setTimeout(() => resolve(null), 5000);
  });
}

export const Notifications = PushNotification;
