import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  NativeSyntheticEvent,
  NativeScrollEvent,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { tabBarStyle } from '@/constants/tab-bar';

export type ScreenProps = {
  children: ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: ('top' | 'right' | 'bottom' | 'left')[];
};

export function Screen({
  children,
  scroll = false,
  style,
  contentStyle,
  edges = ['top', 'left', 'right'],
}: ScreenProps) {
  const navigation = useNavigation();
  const previousOffset = useRef(0);
  const tabBarHidden = useRef(false);
  const tabBarOffset = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    navigation.setOptions({
      tabBarStyle: { ...tabBarStyle, transform: [{ translateY: tabBarOffset }] },
    });

    return () => {
      navigation.setOptions({ tabBarStyle });
    };
  }, [navigation, tabBarOffset]);

  const animateTabBar = (hidden: boolean) => {
    tabBarHidden.current = hidden;
    Animated.timing(tabBarOffset, {
      toValue: hidden ? tabBarStyle.minHeight : 0,
      duration: 220,
      useNativeDriver: true,
    }).start();
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offset = Math.max(0, event.nativeEvent.contentOffset.y);
    const delta = offset - previousOffset.current;
    previousOffset.current = offset;

    const shouldHide = offset > 20 && delta > 4;
    const shouldShow = offset <= 0 || delta < -4;

    if (shouldHide && !tabBarHidden.current) {
      animateTabBar(true);
    } else if (shouldShow && tabBarHidden.current) {
      animateTabBar(false);
    }
  };

  if (scroll) {
    return (
      <SafeAreaView style={[styles.safe, style]} edges={edges}>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, contentStyle]}
          keyboardShouldPersistTaps="handled"
          onScroll={handleScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, style]} edges={edges}>
      <View style={[styles.content, contentStyle]}>{children}</View>
    </SafeAreaView>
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
