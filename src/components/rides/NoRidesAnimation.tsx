import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type NoRidesAnimationProps = {
  onChangeSearch?: () => void;
};

export function NoRidesAnimation({ onChangeSearch }: NoRidesAnimationProps) {
  const drive = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const driveLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(drive, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(280),
        Animated.timing(drive, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    driveLoop.start();
    pulseLoop.start();
    return () => {
      driveLoop.stop();
      pulseLoop.stop();
    };
  }, [drive, pulse]);

  const carX = drive.interpolate({
    inputRange: [0, 1],
    outputRange: [-36, 196],
  });
  const carOpacity = drive.interpolate({
    inputRange: [0, 0.08, 0.82, 1],
    outputRange: [0, 1, 1, 0],
  });
  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.86, 1.18],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0.12],
  });

  return (
    <View style={styles.container} accessibilityRole="summary">
      <View style={styles.stage}>
        <Animated.View
          pointerEvents="none"
          style={[styles.ring, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]}
        />
        <View style={styles.badge}>
          <Text style={styles.badgeMark}>?</Text>
        </View>
        <View style={styles.road}>
          <View style={styles.lane} />
          <Animated.View
            style={[styles.car, { opacity: carOpacity, transform: [{ translateX: carX }] }]}
          >
            <View style={styles.carBody} />
            <View style={styles.carCabin} />
            <View style={styles.wheelRow}>
              <View style={styles.wheel} />
              <View style={styles.wheel} />
            </View>
          </Animated.View>
        </View>
      </View>
      <Text style={styles.title}>No rides found</Text>
      <Text style={styles.description}>
        Nobody is heading this way that day yet. Try another date, or check back when a driver
        publishes a trip.
      </Text>
      {onChangeSearch ? (
        <Button label="Change search" variant="secondary" onPress={onChangeSearch} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing['2xl'],
    gap: spacing.sm,
  },
  stage: {
    width: 220,
    height: 168,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: spacing.md,
  },
  ring: {
    position: 'absolute',
    top: 8,
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
    borderColor: colors.brand.primary,
  },
  badge: {
    position: 'absolute',
    top: 22,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.brand.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeMark: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['3xl'],
    color: colors.brand.primary,
  },
  road: {
    width: '100%',
    height: 46,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.containerLow,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  lane: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    height: 2,
    backgroundColor: colors.surface.borderStrong,
  },
  car: {
    width: 42,
    height: 28,
  },
  carBody: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 6,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.brand.accent,
  },
  carCabin: {
    position: 'absolute',
    left: 10,
    right: 8,
    bottom: 14,
    height: 10,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: colors.brand.primary,
  },
  wheelRow: {
    position: 'absolute',
    left: 4,
    right: 4,
    bottom: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  wheel: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.text.primary,
  },
  title: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.xl,
    color: colors.text.primary,
    textAlign: 'center',
  },
  description: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: typography.size.md * typography.lineHeight.normal,
    maxWidth: 320,
    marginBottom: spacing.md,
  },
});
