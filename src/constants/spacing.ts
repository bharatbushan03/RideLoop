/**
 * GreenCommute Spacing & Layout System
 *
 * A consistent spacing scale for margins, padding, and gaps
 */

export const spacing = {
  // Base spacing units
  xxs: 2,
  xs: 4, // 0.25rem - Tight spacing within components
  sm: 8, // 0.5rem - Sub-sections within cards
  md: 16, // 1rem - Standard spacing between cards
  lg: 24, // 1.5rem - Large gaps
  xl: 32, // 2rem - Extra large spacing
  '2xl': 48,
  xxl: 48, // 3rem - Section spacing
  '3xl': 64,
  '4xl': 64,
  '6xl': 96,

  // Semantic spacing
  gutter: 16, // Standard screen margins on mobile
  gutterLarge: 32, // Screen margins on tablet/desktop
  cardPadding: 16, // Internal card padding
  sectionGap: 16, // Gap between independent sections
  componentGap: 8, // Gap between related components
  elementGap: 4, // Tight gap within elements
} as const;

export const layout = {
  // Border radius
  radius: {
    sm: 8,
    md: 14,
    lg: 18,
    xl: 24,
    full: 9999, // Pills, badges
  },

  // Component heights
  height: {
    button: 48, // Standard button height
    buttonLarge: 56, // Large CTA height
    input: 48, // Input field height
    chip: 32, // Badge/chip height
    avatar: 44, // Profile avatar
    avatarSmall: 32, // Small avatar
  },

  // Screen breakpoints
  breakpoint: {
    mobile: 360,
    tablet: 768,
    desktop: 1024,
  },

  // Safe area
  safeArea: {
    top: 0,
    bottom: 16,
    left: 16,
    right: 16,
  },
} as const;

export const radius = layout.radius;

const shadow = '#12352A';

export const elevation = {
  level0: {
    shadowColor: shadow,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  level1: {
    shadowColor: shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  level2: {
    shadowColor: shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  level3: {
    shadowColor: shadow,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.14,
    shadowRadius: 28,
    elevation: 8,
  },
} as const;

export type Spacing = typeof spacing;
export type Layout = typeof layout;
export type Elevation = typeof elevation;
