import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { Profiler, type ReactNode, useContext, useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { tabBarHidden, tabBarHiddenTarget } from '@/navigation/tab-bar-scroll';
import { performanceEvent } from '@/lib/performance';
import { AssistantClearanceContext } from '@/features/assistant/assistant-layout';

export type ScreenProps = {
  children: ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  performanceName?: string;
};

export function Screen({
  children,
  scroll = false,
  style,
  contentStyle,
  performanceName,
}: ScreenProps) {
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;
  const assistantClearance = useContext(AssistantClearanceContext);
  const floatingControlsInset = tabBarHeight > 0 && assistantClearance > 0
    ? { paddingBottom: tabBarHeight + assistantClearance }
    : undefined;
  const lastOffsetY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      if (tabBarHeight <= 0) {
        return;
      }

      const offsetY = event.contentOffset.y;
      const delta = offsetY - lastOffsetY.value;

      if (offsetY < 12) {
        lastOffsetY.value = offsetY;
        if (tabBarHiddenTarget.value !== 0) {
          tabBarHiddenTarget.value = 0;
          tabBarHidden.value = withTiming(0, { duration: 220 });
        }
        return;
      }

      if (Math.abs(delta) < 10) {
        return;
      }

      lastOffsetY.value = offsetY;
      const nextHidden = delta > 0 ? 1 : 0;
      if (tabBarHiddenTarget.value !== nextHidden) {
        tabBarHiddenTarget.value = nextHidden;
        tabBarHidden.value = withTiming(nextHidden, { duration: 220 });
      }
    },
  });

  useEffect(() => {
    if (!performanceName) return undefined;
    const task = setTimeout(() => {
      performanceEvent('screen.ready', { screen: performanceName });
    }, 0);
    return () => clearTimeout(task);
  }, [performanceName]);

  const onRender = (
    id: string,
    phase: 'mount' | 'update' | 'nested-update',
    actualDuration: number,
    baseDuration: number,
  ) => {
    performanceEvent('react.render', {
      screen: id,
      phase,
      actualDurationMs: Number(actualDuration.toFixed(1)),
      baseDurationMs: Number(baseDuration.toFixed(1)),
    });
  };

  let content: ReactNode;
  if (scroll) {
    content = (
      <SafeAreaView style={[styles.safe, style, floatingControlsInset]}>
        <Animated.ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: spacing['4xl'] + tabBarHeight },
            contentStyle,
          ]}
          keyboardShouldPersistTaps="handled"
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </Animated.ScrollView>
      </SafeAreaView>
    );
  } else {
    content = (
      <SafeAreaView style={[styles.safe, style, floatingControlsInset]}>
        <View
          style={[
            styles.content,
            tabBarHeight > 0 ? { paddingBottom: tabBarHeight } : null,
            contentStyle,
          ]}
        >
          {children}
        </View>
      </SafeAreaView>
    );
  }

  return performanceName ? (
    <Profiler id={performanceName} onRender={onRender}>
      {content}
    </Profiler>
  ) : (
    content
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.surface.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing['4xl'],
  },
});