/**
 * GreenCommute Component Styles
 *
 * Pre-defined component styles following the design system.
 * Use these as base styles for consistent UI components.
 */

import { StyleSheet } from 'react-native';
import { colors } from './colors';
import { typography } from './typography';
import { spacing, layout, elevation } from './spacing';

export const componentStyles = StyleSheet.create({
  // Buttons
  buttonPrimary: {
    backgroundColor: colors.primary.DEFAULT,
    height: layout.height.button,
    borderRadius: layout.radius.md,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
    ...elevation.level1,
  },
  buttonPrimaryText: {
    ...typography.label.lg,
    color: colors.text.onPrimary,
  },

  buttonSecondary: {
    backgroundColor: colors.surface.containerLowest,
    height: layout.height.button,
    borderRadius: layout.radius.md,
    borderWidth: 1,
    borderColor: colors.outline.light,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonSecondaryText: {
    ...typography.label.lg,
    color: colors.primary.DEFAULT,
  },

  buttonCritical: {
    backgroundColor: colors.state.errorSoft,
    height: 44,
    borderRadius: layout.radius.md,
    borderWidth: 1,
    borderColor: colors.state.error,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonCriticalText: {
    ...typography.label.lg,
    color: colors.state.error,
  },

  // Cards
  card: {
    backgroundColor: colors.surface.containerLowest,
    borderRadius: layout.radius.lg,
    borderWidth: 1,
    borderColor: colors.outline.light,
    padding: spacing.cardPadding,
    ...elevation.level1,
  },

  cardElevated: {
    backgroundColor: colors.surface.containerLowest,
    borderRadius: layout.radius.lg,
    borderWidth: 1,
    borderColor: colors.outline.light,
    padding: spacing.cardPadding,
    ...elevation.level2,
  },

  // Input fields
  input: {
    backgroundColor: colors.surface.containerLowest,
    height: layout.height.input,
    borderRadius: layout.radius.md,
    borderWidth: 1.5,
    borderColor: colors.outline.light,
    paddingHorizontal: spacing.md,
    ...typography.body.lg,
    color: colors.text.primary,
  },

  inputFocused: {
    borderColor: colors.primary.DEFAULT,
  },

  inputError: {
    borderColor: colors.state.error,
  },

  // Chips & Badges
  chipVerified: {
    backgroundColor: colors.special.verifiedBg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: layout.radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  chipVerifiedText: {
    ...typography.label.sm,
    color: colors.special.verifiedText,
  },

  chipSeat: {
    backgroundColor: colors.special.seatBg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: layout.radius.full,
    borderWidth: 1,
    borderColor: colors.outline.strong,
  },
  chipSeatText: {
    ...typography.label.sm,
    color: colors.special.seatText,
  },

  chipSeatLow: {
    backgroundColor: colors.special.seatLowBg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: layout.radius.full,
  },
  chipSeatLowText: {
    ...typography.label.sm,
    color: colors.special.seatLowText,
  },

  chipCommunity: {
    backgroundColor: colors.special.communityBg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: layout.radius.full,
  },
  chipCommunityText: {
    ...typography.label.sm,
    color: colors.special.communityText,
  },

  // Route timeline nodes
  routeNodeDeparture: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary.DEFAULT,
  },

  routeNodeWaypoint: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: colors.text.tertiary,
    backgroundColor: colors.surface.containerLowest,
  },

  routeNodeDestination: {
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor: colors.secondary.DEFAULT,
  },

  routeConnector: {
    width: 2,
    backgroundColor: colors.outline.strong,
  },

  // Avatars
  avatar: {
    width: layout.height.avatar,
    height: layout.height.avatar,
    borderRadius: layout.radius.full,
    backgroundColor: colors.surface.container,
    justifyContent: 'center',
    alignItems: 'center',
  },

  avatarSmall: {
    width: layout.height.avatarSmall,
    height: layout.height.avatarSmall,
    borderRadius: layout.radius.full,
    backgroundColor: colors.surface.container,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Container styles
  container: {
    flex: 1,
    backgroundColor: colors.background.DEFAULT,
  },

  screenPadding: {
    paddingHorizontal: spacing.gutter,
  },

  screenPaddingLarge: {
    paddingHorizontal: spacing.gutterLarge,
  },

  // Section spacing
  sectionGap: {
    marginBottom: spacing.sectionGap,
  },

  componentGap: {
    marginBottom: spacing.componentGap,
  },

  // Dividers
  divider: {
    height: 1,
    backgroundColor: colors.outline.light,
  },

  dividerStrong: {
    height: 1,
    backgroundColor: colors.outline.strong,
  },
});

/**
 * Focus ring style for accessibility
 */
export const focusRing = {
  shadowColor: colors.primary.DEFAULT,
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0.08,
  shadowRadius: 3,
  elevation: 0,
};

/**
 * Pressed state style for buttons
 */
export const pressedState = {
  opacity: 0.8,
  transform: [{ scale: 0.98 }],
};
