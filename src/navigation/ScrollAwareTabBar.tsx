import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { StyleSheet, View } from 'react-native';

export function ScrollAwareTabBar({ onHeightChange, ...props }: BottomTabBarProps & { onHeightChange?: (height: number) => void }) {
  return (
    <View
      pointerEvents="box-none"
      style={styles.host}
      onLayout={(event) => {
        const height = event.nativeEvent.layout.height;
        if (height > 0) {
          onHeightChange?.(height);
        }
      }}
    >
      <BottomTabBar {...props} />
    </View>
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
