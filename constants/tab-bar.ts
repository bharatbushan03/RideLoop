import { colors } from '@/constants/colors';

export const tabBarStyle = {
  position: 'absolute' as const,
  backgroundColor: colors.surface.backgroundElevated,
  height: 98,
  minHeight: 50,
  bottom: 0,
  left: 0,
  right: 0,
  borderWidth: 1,
  borderColor: colors.surface.border,
  paddingTop: 2,
  paddingBottom: 45,
};
