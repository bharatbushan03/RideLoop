/**
 * RideLoop design tokens — modern trust and clarity.
 * Direction: deep navy structure, emerald trust cues, and pale blue surfaces.
 */

export const colors = {
  brand: {
    primary: '#001428',
    primaryMuted: '#0F2942',
    primarySoft: '#D1E4FF',
    accent: '#006C49',
    accentSoft: '#D6F8E8',
    ink: '#0B1C30',
  },
  surface: {
    background: '#F8F9FF',
    backgroundElevated: '#FFFFFF',
    card: '#FFFFFF',
    overlay: 'rgba(11, 28, 48, 0.48)',
    border: '#E2E8F0',
    borderStrong: '#CBD5E1',
  },
  text: {
    primary: '#0B1C30',
    secondary: '#43474D',
    tertiary: '#64748B',
    inverse: '#FFFFFF',
    link: '#006C49',
    danger: '#B42318',
    success: '#006C49',
  },
  state: {
    success: '#006C49',
    successSoft: '#ECFDF5',
    warning: '#B45309',
    warningSoft: '#FFFBEB',
    error: '#B42318',
    errorSoft: '#FEE4E2',
    info: '#026AA2',
    infoSoft: '#E0F2FE',
  },
  neutral: {
    white: '#FFFFFF',
    black: '#000000',
    transparent: 'transparent',
  },
} as const;

export type ColorToken = typeof colors;
