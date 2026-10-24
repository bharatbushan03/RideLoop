import { apiJson } from '@/lib/api';
import type { AchievementSummary } from '@/types/gamification';

export function fetchAchievements(): Promise<AchievementSummary> {
  return apiJson<AchievementSummary>('/api/mobile/achievements');
}
