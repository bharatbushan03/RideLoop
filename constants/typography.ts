export const typography = {
  fontFamily: {
    display: 'Outfit_700Bold',
    displayMedium: 'Outfit_600SemiBold',
    sans: 'DMSans_400Regular',
    sansMedium: 'DMSans_500Medium',
    sansSemiBold: 'DMSans_600SemiBold',
    sansBold: 'DMSans_700Bold',
  },
  size: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 18,
    xl: 22,
    '2xl': 28,
    '3xl': 34,
    hero: 40,
  },
  lineHeight: {
    tight: 1.15,
    snug: 1.25,
    normal: 1.45,
    relaxed: 1.6,
  },
  letterSpacing: {
    tight: -0.4,
    normal: 0,
    wide: 0.4,
  },
} as const;

export type TypographyToken = typeof typography;
