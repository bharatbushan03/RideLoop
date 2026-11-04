import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import IconChevronLeft from '@tabler/icons-react-native/IconChevronLeft';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type StepPagerProps = {
  step: number;
  titles: readonly string[];
  onBack: () => void;
  children: ReactNode;
};

export function StepPager({ step, titles, onBack, children }: StepPagerProps) {
  const previousStep = useRef(step);
  const direction = step >= previousStep.current ? 'forward' : 'back';

  useEffect(() => {
    previousStep.current = step;
  }, [step]);

  const title = titles[step] ?? '';

  return (
    <View style={styles.container}>
      <View style={styles.progress} accessibilityRole="progressbar">
        {titles.map((label, index) => (
          <View key={label} style={[styles.segment, index <= step && styles.segmentActive]} />
        ))}
      </View>
      <View style={styles.headingRow}>
        {step > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Back to ${titles[step - 1]}`}
            onPress={onBack}
            style={styles.back}
          >
            <IconChevronLeft color={colors.brand.primary} size={20} strokeWidth={2.25} />
            <Text style={styles.backLabel} numberOfLines={1}>
              {titles[step - 1]}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.backSpacer} />
        )}
        <Text style={styles.count}>
          {step + 1} of {titles.length}
        </Text>
      </View>
      <Text style={styles.question} accessibilityRole="header">
        {title}
      </Text>
      <SlideIn key={`${step}-${direction}`} direction={direction}>
        {children}
      </SlideIn>
    </View>
  );
}

function SlideIn({ direction, children }: { direction: 'forward' | 'back'; children: ReactNode }) {
  const translate = useRef(new Animated.Value(direction === 'forward' ? 56 : -56)).current;
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(translate, {
        toValue: 0,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, translate]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateX: translate }] }}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  progress: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  segment: {
    flex: 1,
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface.container,
  },
  segmentActive: {
    backgroundColor: colors.brand.primary,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  back: {
    flex: 1,
    minWidth: 0,
    minHeight: 32,
    marginRight: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  backSpacer: {
    minHeight: 32,
    flex: 1,
  },
  backLabel: {
    flexShrink: 1,
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.sm,
    color: colors.brand.primary,
  },
  count: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
  },
  question: {
    ...typography.headline.md,
    color: colors.text.primary,
  },
});
