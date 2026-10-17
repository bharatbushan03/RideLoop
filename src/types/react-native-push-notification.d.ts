declare module 'react-native-push-notification' {
  type PushNotificationToken = {
    token: string;
    os: string;
    id?: string;
    name?: string;
  };

  type PushNotificationPermissions = {
    alert?: boolean;
    badge?: boolean;
    sound?: boolean;
  };

  type PushNotificationConfig = {
    onRegister?: (token: PushNotificationToken) => void;
    onNotification?: (notification: unknown) => void;
    onRegistrationError?: (error: unknown) => void;
    permissions?: PushNotificationPermissions;
    popInitialNotification?: boolean;
    requestPermissions?: boolean;
  };

  type ChannelConfig = {
    channelId: string;
    channelName: string;
    channelDescription?: string;
    playSound?: boolean;
    soundName?: string;
    importance?: number;
    vibrate?: boolean;
  };

  type PushNotificationApi = {
    configure(config: PushNotificationConfig): void;
    createChannel(config: ChannelConfig, callback: (created: boolean) => void): void;
    channelExists(channelId: string, callback: (exists: boolean) => void): void;
    checkPermissions(callback: (permissions: PushNotificationPermissions) => void): void;
    requestPermissions(
      permissions?: PushNotificationPermissions,
      callback?: (permissions: PushNotificationPermissions) => void,
    ): void;
    localNotification(notification: Record<string, unknown>): void;
    cancelAllLocalNotifications(): void;
    unregister(): void;
  };

  const PushNotification: PushNotificationApi;
  export default PushNotification;
}
