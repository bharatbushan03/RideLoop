/**
 * RideLoop Design System - Natural & Professional
 *
 * A clean, professional design system with natural, sophisticated colors.
 * Emphasizes trust, safety, and community coordination with a refined aesthetic.
 */

export const colors = {
  brand: {
    primary: '#1E3A5F',      // Deep Navy Blue
    primarySoft: '#E8EDF3',  // Soft Blue-Gray
    primaryMuted: '#5A6B7C', // Muted Blue-Gray
    accent: '#2D6A4F',       // Forest Green
    accentSoft: '#E8F0EC',   // Soft Green
    // Additional accent colors
    blue: '#3D5A80',         // Muted Blue
    purple: '#6B5B7C',       // Muted Purple
    orange: '#C17C3D',       // Muted Orange
    teal: '#4A7C6B',         // Muted Teal
  },

  // Primary - Deep Navy Blue
  // Anchors primary CTAs, headers, and high-emphasis elements
  primary: {
    DEFAULT: '#1E3A5F',
    light: '#2D4A6F',
    lighter: '#4A5F7A',
    dark: '#152A47',
    container: '#1E3A5F',
    onContainer: '#A8B5C8',
    fixed: '#E8EDF3',
    fixedDim: '#C5D0DB',
    onFixed: '#1A2F4A',
    onFixedVariant: '#2D4A6F',
  },

  // Secondary - Forest Green
  // Trust mechanics: verification badges, confirmations, checkpoints
  secondary: {
    DEFAULT: '#2D6A4F',
    light: '#4A7A5F',
    dark: '#1F4A3A',
    container: '#4A7A5F',
    onContainer: '#1F4A3A',
    fixed: '#6A8A7A',
    fixedDim: '#4A7A5F',
    onFixed: '#1A3A2A',
    onFixedVariant: '#2D6A4F',
  },

  // Tertiary - Warm Amber
  // Non-punitive alerts: seat warnings, detour notices
  tertiary: {
    DEFAULT: '#C17C3D',
    light: '#D48F5A',
    dark: '#8B5A2A',
    container: '#D48F5A',
    onContainer: '#5A3A1A',
    fixed: '#E5A77A',
    fixedDim: '#D48F5A',
    onFixed: '#4A2A1A',
    onFixedVariant: '#8B5A2A',
  },

  // Surface colors - Natural whites and grays
  surface: {
    DEFAULT: '#FFFFFF',
    background: '#F5F7F9',
    backgroundElevated: '#FFFFFF',
    card: '#FFFFFF',
    border: '#D1D5DB',
    borderStrong: '#8A8E93',
    dim: '#C0C4C9',
    bright: '#F5F7F9',
    containerLowest: '#FFFFFF',
    containerLow: '#EBEEF1',
    container: '#E0E4E8',
    containerHigh: '#D1D5DB',
    containerHighest: '#8A8E93',
    variant: '#D1D5DB',
    tint: '#5A6B7C',
    inverseSurface: '#2A2F35',
    inverseOnSurface: '#EBEEF1',
  },

  // Text colors
  text: {
    primary: '#1A1F23',
    secondary: '#4A4F55',
    tertiary: '#6A6F75',
    inverse: '#FFFFFF',
    link: '#1E3A5F',
    onPrimary: '#FFFFFF',
    onSecondary: '#FFFFFF',
    onTertiary: '#FFFFFF',
    onSurface: '#1A1F23',
    onSurfaceVariant: '#4A4F55',
  },

  // Borders and outlines
  outline: {
    DEFAULT: '#8A8E93',
    variant: '#D1D5DB',
    light: '#EBEEF1',
    strong: '#C0C4C9',
  },

  // State colors - Natural and professional
  state: {
    // Success - Forest Green
    success: '#2D6A4F',
    successSoft: '#E8F0EC',
    onSuccess: '#FFFFFF',
    onSuccessContainer: '#1F4A3A',

    // Warning - Warm Amber
    warning: '#C17C3D',
    warningSoft: '#F5EDE4',
    onWarning: '#FFFFFF',
    onWarningContainer: '#5A3A1A',

    // Error - Muted Red
    error: '#C53030',
    errorSoft: '#F5E8E8',
    onError: '#FFFFFF',
    onErrorContainer: '#8B2020',

    // Info - Muted Blue
    info: '#3D5A80',
    infoSoft: '#E8EDF3',
    onInfo: '#FFFFFF',
  },

  // Special purpose - Natural accents
  special: {
    // Gender/Community preferences
    communityBg: '#F0E8F0',
    communityText: '#6B5B7C',

    // Verified badges
    verifiedBg: '#E8F0EC',
    verifiedText: '#2D6A4F',

    // Seat availability
    seatBg: '#F5F7F9',
    seatText: '#1A1F23',
    seatLowBg: '#F5EDE4',
    seatLowText: '#5A3A1A',
    
    // Price highlighting
    priceHighlight: '#1E3A5F',
    priceBg: '#E8EDF3',
    
    // Premium features
    premiumBg: '#F5EDE4',
    premiumText: '#5A3A1A',
    
    // Driver rating
    ratingBg: '#F5EDE4',
    ratingText: '#8B5A2A',
  },

  // Background
  background: {
    DEFAULT: '#F5F7F9',
    onBackground: '#1A1F23',
  },

  // Neutral utilities
  neutral: {
    white: '#FFFFFF',
    black: '#000000',
    transparent: 'transparent',
  },

  // Overlays
  overlay: {
    light: 'rgba(26, 31, 35, 0.04)',
    medium: 'rgba(26, 31, 35, 0.08)',
    dark: 'rgba(26, 31, 35, 0.48)',
  },
} as const;

export type ColorToken = typeof colors;
