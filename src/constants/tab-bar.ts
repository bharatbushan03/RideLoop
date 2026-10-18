import { Platform } from 'react-native';
import { colors } from '@/constants/colors';

export const tabBarStyle = {
  backgroundColor: colors.surface.backgroundElevated,
  borderTopWidth: 1,
  borderTopColor: colors.surface.border,
  paddingTop: 4,
  paddingBottom: Platform.OS === 'ios' ? 18 : 8,
  height: Platform.OS === 'ios' ? 84 : 72,
  elevation: 8,
  shadowColor: '#000',
  shadowOffset: { width: 0, height: -2 },
  shadowOpacity: 0.05,
  shadowRadius: 4,
};

export const tabBarItemStyle = {
  flex: 1,
  marginVertical: 3,
  paddingVertical: 3,
};
