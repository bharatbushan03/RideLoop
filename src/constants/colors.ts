/**
 * GreenCommute color system.
 *
 * Warm paper surfaces, forest green for actions, and teal for highlights.
 * Status colors stay distinct: green success, blue info, amber warning, red error.
 */

export const colors = {
  brand: {
    primary: '#0C6B4C',
    primarySoft: '#E5F4EC',
    primaryMuted: '#4E675C',
    accent: '#0F5F66',
    accentSoft: '#E5F3F3',
  },

  primary: {
    DEFAULT: '#0C6B4C',
  },

  secondary: {
    DEFAULT: '#0F5F66',
  },

  tertiary: {
    DEFAULT: '#A15C12',
  },

  surface: {
    background: '#F7F6F2',
    backgroundElevated: '#FFFFFF',
    card: '#FFFFFF',
    border: '#E4E2DC',
    borderStrong: '#CBC8C0',
    containerLowest: '#FFFFFF',
    containerLow: '#EEECE6',
    container: '#E3E1DA',
  },

  text: {
    primary: '#121C18',
    secondary: '#3A4F46',
    tertiary: '#5C6F66',
    inverse: '#FFFFFF',
    onPrimary: '#FFFFFF',
  },

  outline: {
    light: '#EEECE7',
    strong: '#D5D3CC',
  },

  state: {
    success: '#0C6B4C',
    successSoft: '#E5F4EC',

    warning: '#A15C12',
    warningSoft: '#FBF3E6',

    error: '#B42318',
    errorSoft: '#FDECEC',

    info: '#1A5F99',
    infoSoft: '#E7F1FA',
  },

  special: {
    communityBg: '#F3EEF6',
    communityText: '#5E4D72',

    verifiedBg: '#E5F4EC',
    verifiedText: '#0C6B4C',

    seatBg: '#F7F6F2',
    seatText: '#121C18',
    seatLowBg: '#FBF3E6',
    seatLowText: '#6A3E10',
  },

  background: {
    DEFAULT: '#F7F6F2',
  },
} as const;

export type ColorToken = typeof colors;
