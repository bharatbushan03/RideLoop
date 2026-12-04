import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { PERSISTED_HOME_CACHE_MAX_AGE } from '@/lib/query-client';
import { useAuth } from '@/lib/auth-provider';
import { createRealtimeChannel, supabase } from '@/lib/supabase';
import { fetchPersonalImpact } from '@/services/impact';
import { fetchAchievements } from '@/services/gamification';
import type { AchievementSummary } from '@/types/gamification';
import type { GreenImpactSummary } from '@/types/impact';

export type HomeAnnouncement = {
  id: string;
  title: string;
  body: string;
};

async function fetchAnnouncements(): Promise<HomeAnnouncement[]> {
  const { data, error } = await supabase
    .from('announcements')
    .select('id, title, body')
    .order('created_at', { ascending: false })
    .limit(3);
  if (error) throw error;
  return data ?? [];
}

export function useHomeData() {
  const { profile } = useAuth();
  const userId = profile?.id;
  const organizationId = profile?.organization_id;
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId || !organizationId) return undefined;
    const channel = createRealtimeChannel(`achievements:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'point_ledger',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['home', 'achievements', userId] });
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_badges',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['home', 'achievements', userId] });
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'green_impact_records',
          filter: `organization_id=eq.${organizationId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['home', 'impact', userId] });
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'announcements',
          filter: `organization_id=eq.${organizationId}`,
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ['home', 'announcements', organizationId],
          });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [organizationId, queryClient, userId]);

  const announcements = useQuery({
    queryKey: ['home', 'announcements', organizationId ?? 'none'],
    queryFn: fetchAnnouncements,
    enabled: Boolean(organizationId),
    staleTime: 5 * 60_000,
    gcTime: PERSISTED_HOME_CACHE_MAX_AGE,
  });
  const impact = useQuery<GreenImpactSummary>({
    queryKey: ['home', 'impact', userId ?? 'anon'],
    queryFn: fetchPersonalImpact,
    enabled: Boolean(userId),
    staleTime: 2 * 60_000,
    gcTime: PERSISTED_HOME_CACHE_MAX_AGE,
  });
  const achievements = useQuery<AchievementSummary>({
    queryKey: ['home', 'achievements', userId ?? 'anon'],
    queryFn: fetchAchievements,
    enabled: Boolean(userId),
    staleTime: 2 * 60_000,
    gcTime: PERSISTED_HOME_CACHE_MAX_AGE,
  });

  return {
    notices: announcements.data ?? [],
    impact: impact.data ?? null,
    achievements: achievements.data ?? null,
  };
}
