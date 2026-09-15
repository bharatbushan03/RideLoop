/**
 * RideLoop Typography System
 *
 * Fonts:
 * - Plus Jakarta Sans: Headlines and structural landmarks (friendly, contemporary)
 * - Inter: Functional data, high-density information
 *
 * All numeric data uses tabular figures for alignment
 */

export const typography = {
  fontFamily: {
    display: 'PlusJakartaSans_700Bold',
    displayMedium: 'PlusJakartaSans_600SemiBold',
    sans: 'Inter_400Regular',
    sansMedium: 'Inter_500Medium',
    sansSemiBold: 'Inter_600SemiBold',
    sansBold: 'Inter_700Bold',
  },

  size: {
    xxs: 10,
    xs: 12,
    sm: 14,
    md: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 32,
  },

  lineHeight: {
    tight: 1.2,
    snug: 1.333,
    normal: 1.5,
    relaxed: 1.75,
  },

  letterSpacing: {
    tight: -0.2,
    normal: 0,
    wide: 0.4,
  },

  // Headlines - Plus Jakarta Sans
  headline: {
    xl: {
      fontFamily: 'PlusJakartaSans_700Bold',
      fontSize: 32,
      lineHeight: 40,
      fontWeight: '700' as const,
    },
    lg: {
      fontFamily: 'PlusJakartaSans_700Bold',
      fontSize: 24,
      lineHeight: 32,
      fontWeight: '700' as const,
    },
    md: {
      fontFamily: 'PlusJakartaSans_600SemiBold',
      fontSize: 20,
      lineHeight: 28,
      fontWeight: '600' as const,
    },
    sm: {
      fontFamily: 'PlusJakartaSans_600SemiBold',
      fontSize: 18,
      lineHeight: 24,
      fontWeight: '600' as const,
    },
  },

  // Body text - Inter
  body: {
    lg: {
      fontFamily: 'Inter_400Regular',
      fontSize: 16,
      lineHeight: 24,
      fontWeight: '400' as const,
    },
    md: {
      fontFamily: 'Inter_400Regular',
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '400' as const,
    },
    sm: {
      fontFamily: 'Inter_400Regular',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '400' as const,
    },
  },

  // Labels - Inter (medium-weight)
  label: {
    lg: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '600' as const,
    },
    md: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '600' as const,
    },
    sm: {
      fontFamily: 'Inter_500Medium',
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '500' as const,
    },
  },

  // Numeric data - Tabular figures
  numeric: {
    lg: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 16,
      lineHeight: 24,
      fontWeight: '600' as const,
      fontVariant: ['tabular-nums'] as const,
    },
    md: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '600' as const,
      fontVariant: ['tabular-nums'] as const,
    },
    sm: {
      fontFamily: 'Inter_500Medium',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500' as const,
      fontVariant: ['tabular-nums'] as const,
    },
  },
} as const;

export type Typography = typeof typography;

/**
 * Helper function to get typography styles
 *
 * @example
 * <Text style={getTypography('headline', 'lg')}>Welcome</Text>
 */
export function getTypography(
  category: keyof typeof typography,
  size: 'xl' | 'lg' | 'md' | 'sm',
): (typeof typography)[typeof category][typeof size] {
  return typography[category][size] as any;
}
