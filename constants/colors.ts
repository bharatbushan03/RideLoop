/**
 * RideLoop Design System - Light & Simple
 *
 * A clean, modern design system with light surfaces and clear contrast.
 * Emphasizes trust, safety, and community coordination.
 */

export const colors = {
  brand: {
    primary: '#0F2942',
    primarySoft: '#E5EEFF',
    primaryMuted: '#49607C',
    accent: '#10B981',
    accentSoft: '#ECFDF5',
  },

  // Primary - Deep Midnight Navy
  // Anchors primary CTAs, headers, and high-emphasis elements
  primary: {
    DEFAULT: '#0F2942',
    light: '#314863',
    lighter: '#49607c',
    dark: '#001428',
    container: '#0F2942',
    onContainer: '#7991af',
    fixed: '#d1e4ff',
    fixedDim: '#b0c9e8',
    onFixed: '#011d35',
    onFixedVariant: '#314863',
  },

  // Secondary - Emerald Green
  // Trust mechanics: verification badges, confirmations, checkpoints
  secondary: {
    DEFAULT: '#10B981',
    light: '#4edea3',
    dark: '#006c49',
    container: '#6cf8bb',
    onContainer: '#00714d',
    fixed: '#6ffbbe',
    fixedDim: '#4edea3',
    onFixed: '#002113',
    onFixedVariant: '#005236',
  },

  // Tertiary - Warm Amber
  // Non-punitive alerts: seat warnings, detour notices
  tertiary: {
    DEFAULT: '#F59E0B',
    light: '#ffb95f',
    dark: '#653e00',
    container: '#3b2200',
    onContainer: '#c77f00',
    fixed: '#ffddb8',
    fixedDim: '#ffb95f',
    onFixed: '#2a1700',
    onFixedVariant: '#653e00',
  },

  // Surface colors - Light and airy
  surface: {
    DEFAULT: '#f8f9ff',
    background: '#f8f9ff',
    backgroundElevated: '#ffffff',
    card: '#ffffff',
    border: '#c3c6ce',
    borderStrong: '#74777e',
    dim: '#cbdbf5',
    bright: '#f8f9ff',
    containerLowest: '#ffffff',
    containerLow: '#eff4ff',
    container: '#e5eeff',
    containerHigh: '#dce9ff',
    containerHighest: '#d3e4fe',
    variant: '#d3e4fe',
    tint: '#49607c',
    inverseSurface: '#213145',
    inverseOnSurface: '#eaf1ff',
  },

  // Text colors
  text: {
    primary: '#0b1c30',
    secondary: '#43474d',
    tertiary: '#64748B',
    inverse: '#ffffff',
    link: '#006c49',
    onPrimary: '#ffffff',
    onSecondary: '#ffffff',
    onTertiary: '#ffffff',
    onSurface: '#0b1c30',
    onSurfaceVariant: '#43474d',
  },

  // Borders and outlines
  outline: {
    DEFAULT: '#74777e',
    variant: '#c3c6ce',
    light: '#E2E8F0',
    strong: '#CBD5E1',
  },

  // State colors
  state: {
    // Success - Emerald
    success: '#10B981',
    successSoft: '#ECFDF5',
    onSuccess: '#ffffff',
    onSuccessContainer: '#047857',

    // Warning - Amber
    warning: '#F59E0B',
    warningSoft: '#FFFBEB',
    onWarning: '#ffffff',
    onWarningContainer: '#B45309',

    // Error - Red
    error: '#ba1a1a',
    errorSoft: '#ffdad6',
    onError: '#ffffff',
    onErrorContainer: '#93000a',

    // Info - Blue
    info: '#026AA2',
    infoSoft: '#E0F2FE',
    onInfo: '#ffffff',
  },

  // Special purpose
  special: {
    // Gender/Community preferences
    communityBg: '#F5F3FF',
    communityText: '#6D28D9',

    // Verified badges
    verifiedBg: '#ECFDF5',
    verifiedText: '#047857',

    // Seat availability
    seatBg: '#F8FAFC',
    seatText: '#0F2942',
    seatLowBg: '#FFFBEB',
    seatLowText: '#B45309',
  },

  // Background
  background: {
    DEFAULT: '#f8f9ff',
    onBackground: '#0b1c30',
  },

  // Neutral utilities
  neutral: {
    white: '#ffffff',
    black: '#000000',
    transparent: 'transparent',
  },

  // Overlays
  overlay: {
    light: 'rgba(15, 41, 66, 0.04)',
    medium: 'rgba(15, 41, 66, 0.08)',
    dark: 'rgba(15, 41, 66, 0.48)',
  },
} as const;

export type ColorToken = typeof colors;
