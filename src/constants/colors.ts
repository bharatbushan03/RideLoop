/**
 * GreenCommute Design System - Natural & Professional
 *
 * A clean, professional design system with natural, sophisticated colors.
 * Emphasizes trust, safety, and community coordination with a refined aesthetic.
 */

export const colors = {
  brand: {
    primary: '#1E3A5F', // Deep Navy Blue
    primarySoft: '#E8EDF3', // Soft Blue-Gray
    primaryMuted: '#5A6B7C', // Muted Blue-Gray
    accent: '#2D6A4F', // Forest Green
    accentSoft: '#E8F0EC', // Soft Green
  },

  // Primary - Deep Navy Blue
  // Anchors primary CTAs, headers, and high-emphasis elements
  primary: {
    DEFAULT: '#1E3A5F',
  },

  // Secondary - Forest Green
  // Trust mechanics: verification badges, confirmations, checkpoints
  secondary: {
    DEFAULT: '#2D6A4F',
  },

  // Tertiary - Warm Amber
  // Non-punitive alerts: seat warnings, detour notices
  tertiary: {
    DEFAULT: '#C17C3D',
  },

  // Surface colors - Natural whites and grays
  surface: {
    background: '#F5F7F9',
    backgroundElevated: '#FFFFFF',
    card: '#FFFFFF',
    border: '#D1D5DB',
    borderStrong: '#8A8E93',
    containerLowest: '#FFFFFF',
    containerLow: '#EBEEF1',
    container: '#E0E4E8',
  },

  // Text colors
  text: {
    primary: '#1A1F23',
    secondary: '#4A4F55',
    tertiary: '#6A6F75',
    inverse: '#FFFFFF',
    onPrimary: '#FFFFFF',
  },

  // Borders and outlines
  outline: {
    light: '#EBEEF1',
    strong: '#C0C4C9',
  },

  // State colors - Natural and professional
  state: {
    // Success - Forest Green
    success: '#2D6A4F',
    successSoft: '#E8F0EC',

    // Warning - Warm Amber
    warning: '#C17C3D',
    warningSoft: '#F5EDE4',

    // Error - Muted Red
    error: '#C53030',
    errorSoft: '#F5E8E8',

    // Info - Muted Blue
    info: '#3D5A80',
    infoSoft: '#E8EDF3',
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
  },

  // Background
  background: {
    DEFAULT: '#F5F7F9',
  },
} as const;

export type ColorToken = typeof colors;
