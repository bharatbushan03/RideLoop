import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { Profiler, type ReactNode, useContext, useEffect } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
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
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: spacing['4xl'] + tabBarHeight },
            contentStyle,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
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