import { type ReactNode, useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

type FadeInProps = {
  children: ReactNode;
  duration?: number;
  delay?: number;
  style?: StyleProp<ViewStyle>;
  from?: 'top' | 'bottom' | 'left' | 'right' | 'opacity';
};

export function FadeIn({
  children,
  duration = 300,
  delay = 0,
  style,
  from = 'opacity',
}: FadeInProps) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const translateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animations = [
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration,
        delay,
        useNativeDriver: true,
      }),
    ];

    if (from !== 'opacity') {
      animations.push(
        Animated.timing(translateAnim, {
          toValue: 0,
          duration,
          delay,
          useNativeDriver: true,
        }),
      );
    }

    Animated.parallel(animations).start();
  }, [duration, delay, from]);

  const getInitialTranslate = () => {
    switch (from) {
      case 'top':
        return -20;
      case 'bottom':
        return 20;
      case 'left':
        return -20;
      case 'right':
        return 20;
      default:
        return 0;
    }
  };

  const getTransform = () => {
    switch (from) {
      case 'top':
      case 'bottom':
        return [{ translateY: translateAnim }];
      case 'left':
      case 'right':
        return [{ translateX: translateAnim }];
      default:
        return [];
    }
  };

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: fadeAnim,
          transform: getTransform(),
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}