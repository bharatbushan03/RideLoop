import { colors } from '@/constants/colors';
import { elevation } from '@/constants/spacing';

export const tabBarStyle = {
  backgroundColor: colors.surface.backgroundElevated,
  borderTopWidth: 0,
  marginHorizontal: 12,
  borderRadius: 22,
  paddingTop: 6,
  ...elevation.level2,
};

export const tabBarItemStyle = {
  flex: 1,
  borderRadius: 16,
  marginHorizontal: 2,
  paddingVertical: 2,
};
