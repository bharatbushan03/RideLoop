import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  GestureResponderEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const MAX_TRANSLATE_Y = -SCREEN_HEIGHT + 50;

type BottomSheetProps = {
  children?: ReactNode;
  title?: string;
  onClose?: () => void;
  style?: StyleProp<ViewStyle>;
  snapPoints?: number[];
  initialSnapIndex?: number;
};

export function BottomSheet({
  children,
  title,
  onClose,
  style,
  snapPoints = [0.3, 0.6, 0.9],
  initialSnapIndex = 1,
}: BottomSheetProps) {
  const translateY = useRef(new Animated.Value(0)).current;
  const [currentSnapIndex, setCurrentSnapIndex] = useState(initialSnapIndex);

  useEffect(() => {
    const initialTranslateY = -SCREEN_HEIGHT * snapPoints[initialSnapIndex];
    translateY.setValue(initialTranslateY);
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dy) > 5;
      },
      onPanResponderMove: (_, gestureState) => {
        translateY.setValue(gestureState.dy);
      },
      onPanResponderRelease: (_, gestureState) => {
        const { dy } = gestureState;
        const currentY = translateY._value;
        
        // Determine which snap point to snap to
        let newSnapIndex = currentSnapIndex;
        
        if (dy < -50) {
          // Swiped up
          newSnapIndex = Math.min(currentSnapIndex + 1, snapPoints.length - 1);
        } else if (dy > 50) {
          // Swiped down
          newSnapIndex = Math.max(currentSnapIndex - 1, 0);
        }
        
        if (newSnapIndex === 0 && currentSnapIndex === 0) {
          // Close if at bottom and swiped down
          onClose?.();
          return;
        }
        
        setCurrentSnapIndex(newSnapIndex);
        const targetTranslateY = -SCREEN_HEIGHT * snapPoints[newSnapIndex];
        Animated.spring(translateY, {
          toValue: targetTranslateY,
          useNativeDriver: true,
          damping: 20,
          stiffness: 150,
        }).start();
      },
    }),
  ).current;

  const handleClose = () => {
    Animated.spring(translateY, {
      toValue: SCREEN_HEIGHT,
      useNativeDriver: true,
      damping: 20,
      stiffness: 150,
    }).start(() => {
      onClose?.();
    });
  };

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={handleClose} />
      <Animated.View
        style={[
          styles.bottomSheet,
          {
            transform: [{ translateY }],
          },
          style,
        ]}
        {...panResponder.panHandlers}
      >
        <View style={styles.handle} />
        {title && (
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable
              onPress={handleClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Text style={styles.closeButtonLabel}>✕</Text>
            </Pressable>
          </View>
        )}
        <View style={styles.content}>{children}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface.backgroundElevated,
    borderTopLeftRadius: radius['2xl'],
    borderTopRightRadius: radius['2xl'],
    paddingTop: spacing.sm,
    paddingBottom: spacing['3xl'],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 24,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: colors.surface.borderStrong,
    borderRadius: radius.full,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  title: {
    fontFamily: typography.fontFamily.displayMedium,
    fontSize: typography.size.lg,
    color: colors.text.primary,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.surface.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonLabel: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.lg,
    color: colors.text.secondary,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
});