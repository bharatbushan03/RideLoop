export type AchievementSummary = {
  points: number;
  badges: {
    badge_code: string;
    earned_at: string;
    badges?: { name?: string; description?: string } | null;
  }[];
};
