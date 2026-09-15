import { colors } from '@/constants/colors';

export const tabBarStyle = {
  position: 'absolute' as const,
  backgroundColor: colors.surface.backgroundElevated,
  height: 68,
  minHeight: 60,
  bottom: 0,
  left: 0,
  right: 0,
  borderTopWidth: 1,
  borderTopColor: colors.surface.border,
  paddingTop: 6,
  paddingBottom: 8,
};
