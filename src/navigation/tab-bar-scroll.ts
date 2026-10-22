import { makeMutable, type SharedValue } from 'react-native-reanimated';

/** 0 = visible, 1 = hidden. Shared by the tab bar and scrolling screens. */
export const tabBarHidden: SharedValue<number> = makeMutable(0);

/** Last requested state, so a fling does not restart the animation every frame. */
export const tabBarHiddenTarget: SharedValue<number> = makeMutable(0);

/** Measured tab bar height, used as the slide-off distance. */
export const tabBarTravel: SharedValue<number> = makeMutable(80);
