import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth-provider';
import { supabase } from '@/lib/supabase';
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

  const announcements = useQuery({
    queryKey: ['home', 'announcements', organizationId ?? 'none'],
    queryFn: fetchAnnouncements,
    enabled: Boolean(organizationId),
    staleTime: 5 * 60_000,
  });
  const impact = useQuery<GreenImpactSummary>({
    queryKey: ['home', 'impact', userId ?? 'anon'],
    queryFn: fetchPersonalImpact,
    enabled: Boolean(userId),
    staleTime: 2 * 60_000,
  });
  const achievements = useQuery<AchievementSummary>({
    queryKey: ['home', 'achievements', userId ?? 'anon'],
    queryFn: fetchAchievements,
    enabled: Boolean(userId),
    staleTime: 2 * 60_000,
  });

  return {
    notices: announcements.data ?? [],
    impact: impact.data ?? null,
    achievements: achievements.data ?? null,
  };
}
