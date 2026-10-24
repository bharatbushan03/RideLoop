import { useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/constants/app';
import { useAuth } from '@/lib/auth-provider';
import { supabase } from '@/lib/supabase';
import {
  getPushPermissionStatus,
  openNotificationSettings,
  requestPushPermission,
  subscribeToPushTokenRefresh,
  syncPushTokenWithServer,
  unregisterPushToken,
} from '@/services/notifications';
import { defaultNotificationPreferences } from '@/utils/notifications';
import type { NotificationPreferences } from '@/types/notifications';

async function fetchPreferences(userId: string): Promise<NotificationPreferences> {
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  const defaults = defaultNotificationPreferences();
  if (!data) {
    return defaults;
  }
  return {
    ride_requests: data.ride_requests,
    request_updates: data.request_updates,
    ride_cancellations: data.ride_cancellations,
    ride_reminders: data.ride_reminders,
    ride_completions: data.ride_completions,
    ratings: data.ratings,
    achievements: data.achievements ?? true,
  };
}

export function useNotificationPreferences() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: QUERY_KEYS.notifications.preferences(userId ?? 'anon'),
    queryFn: () => fetchPreferences(userId!),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
}

export function useSetNotificationPreferences() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: async (prefs: Partial<NotificationPreferences>) => {
      const { error } = await supabase.rpc('set_notification_preferences', {
        p_ride_requests: prefs.ride_requests ?? true,
        p_request_updates: prefs.request_updates ?? true,
        p_ride_cancellations: prefs.ride_cancellations ?? true,
        p_ride_reminders: prefs.ride_reminders ?? true,
        p_ride_completions: prefs.ride_completions ?? true,
        p_ratings: prefs.ratings ?? true,
        p_achievements: prefs.achievements ?? true,
      });
      if (error) {
        throw error;
      }
    },
    onSuccess: () => {
      if (userId) {
        void queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.notifications.preferences(userId),
        });
      }
    },
  });
}

/**
 * Registers the device for push while signed in, and keeps the token fresh
 * when the OS rotates it. Degrades gracefully when permission is denied.
 */
export function usePushRegistration() {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    void syncPushTokenWithServer();
    const unsubscribe = subscribeToPushTokenRefresh(() => {
      void syncPushTokenWithServer();
    });
    return unsubscribe;
  }, [isAuthenticated]);
}

/** Device push permission status for the settings UI. */
export function usePushPermissionStatus() {
  const { isAuthenticated } = useAuth();
  const status = useQuery({
    queryKey: QUERY_KEYS.notifications.pushStatus(isAuthenticated ? 'authed' : 'anon'),
    queryFn: getPushPermissionStatus,
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
  return status.data ?? 'undetermined';
}

export function useEnablePush() {
  return useMutation({
    mutationFn: async () => {
      const granted = await requestPushPermission();
      if (granted) {
        return syncPushTokenWithServer();
      }
      return null;
    },
  });
}

export function useOpenNotificationSettings() {
  return useMemo(() => () => void openNotificationSettings(), []);
}

/**
 * Fire-and-forget call into the server-side reminder generator. The server is
 * the source of truth (also scheduled via cron); this is a best-effort nudge
 * so reminders arrive even before cron is wired up. Idempotent server-side.
 */
export function useUpcomingRideReminders() {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    void supabase.rpc('notify_upcoming_ride_reminders').then(({ error }) => {
      if (error) {
        console.warn('Upcoming ride reminders check failed:', error.message);
      }
    });
  }, [isAuthenticated]);
}

/**
 * Revokes the device token server-side on sign-out.
 */
export function useRevokePushOnSignOut() {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) {
      return;
    }
    void unregisterPushToken();
  }, [isAuthenticated]);
}
