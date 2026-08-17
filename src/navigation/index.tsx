import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackParamList } from './RootNavigator';
import type { TabParamList } from './TabNavigator';

export { RootNavigator } from './RootNavigator';
export { AuthNavigator } from './AuthNavigator';
export { TabNavigator } from './TabNavigator';
export type { RootStackParamList } from './RootNavigator';
export type { AuthStackParamList } from './AuthNavigator';
export type { TabParamList } from './TabNavigator';

/**
 * Navigation prop of a tab screen that can also push root-stack screens
 * (RidePreview, RideSuccess, EditRide).
 */
export type RideFlowTabNavigationProp<T extends keyof TabParamList> = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, T>,
  NativeStackNavigationProp<RootStackParamList>
>;
