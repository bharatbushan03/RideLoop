/**
 * GreenCommute type system.
 *
 * Plus Jakarta Sans for titles. Inter for labels, buttons, and body copy.
 * Sizes step up clearly: captions, body, section titles, then page titles.
 */

export const typography = {
  fontFamily: {
    display: 'PlusJakartaSans_700Bold',
    displayMedium: 'PlusJakartaSans_700Bold',
    sans: 'Inter_400Regular',
    sansMedium: 'Inter_500Medium',
    sansSemiBold: 'Inter_600SemiBold',
    sansBold: 'Inter_700Bold',
  },

  size: {
    xxs: 11,
    xs: 12,
    sm: 14,
    md: 16,
    lg: 18,
    xl: 22,
    '2xl': 28,
    '3xl': 36,
  },

  lineHeight: {
    snug: 1.2,
    normal: 1.45,
    relaxed: 1.6,
  },

  letterSpacing: {
    tight: -0.6,
    wide: 0.6,
  },

  caption: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
    fontWeight: '400' as const,
  },

  headline: {
    sm: {
      fontFamily: 'PlusJakartaSans_700Bold',
      fontSize: 22,
      lineHeight: 28,
      letterSpacing: -0.4,
      fontWeight: '700' as const,
    },
    md: {
      fontFamily: 'PlusJakartaSans_700Bold',
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.6,
      fontWeight: '700' as const,
    },
  },

  body: {
    sm: {
      fontFamily: 'Inter_400Regular',
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '400' as const,
    },
    lg: {
      fontFamily: 'Inter_400Regular',
      fontSize: 16,
      lineHeight: 24,
      fontWeight: '400' as const,
    },
  },

  label: {
    lg: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '600' as const,
    },
    sm: {
      fontFamily: 'Inter_500Medium',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500' as const,
    },
  },
} as const;

export type Typography = typeof typography;
