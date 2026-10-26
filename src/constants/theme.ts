/**
 * GreenCommute Design System Theme
 *
 * Complete theme configuration combining colors, typography, spacing, and layout.
 * Use this as the single source of truth for all design tokens.
 */

import { colors } from './colors';
import { typography } from './typography';
import { spacing, layout, elevation } from './spacing';

export const theme = {
  colors,
  typography,
  spacing,
  layout,
  elevation,
} as const;

export type Theme = typeof theme;

// Re-export for convenience
export { colors, typography, spacing, layout, elevation };
