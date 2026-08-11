/**
 * RideLoop design tokens — closed-pilot visual language.
 * Direction: route/motion teal + warm amber CTA on soft sage surfaces.
 */

export const colors = {
  brand: {
    primary: '#0C4A3E',
    primaryMuted: '#1A6B5A',
    primarySoft: '#D8EDE6',
    accent: '#D97706',
    accentSoft: '#FEF3C7',
    ink: '#10231E',
  },
  surface: {
    background: '#F3F7F5',
    backgroundElevated: '#FFFFFF',
    card: '#FFFFFF',
    overlay: 'rgba(16, 35, 30, 0.48)',
    border: '#D5E3DD',
    borderStrong: '#A8C2B7',
  },
  text: {
    primary: '#10231E',
    secondary: '#4A635B',
    tertiary: '#7A9188',
    inverse: '#F8FBFA',
    link: '#0C4A3E',
    danger: '#B42318',
    success: '#027A48',
  },
  state: {
    success: '#027A48',
    successSoft: '#D1FADF',
    warning: '#B54708',
    warningSoft: '#FEF0C7',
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
