import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { tabBarHidden, tabBarTravel } from '@/navigation/tab-bar-scroll';

export function ScrollAwareTabBar({ onHeightChange, ...props }: BottomTabBarProps & { onHeightChange?: (height: number) => void }) {
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: tabBarHidden.value * tabBarTravel.value }],
  }));

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.host, animatedStyle]}
      onLayout={(event) => {
        const height = event.nativeEvent.layout.height;
        if (height > 0) {
          tabBarTravel.value = height;
          onHeightChange?.(height);
        }
      }}
    >
      <BottomTabBar {...props} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
