# RideLoop Design System

A light, simple, and modern design system emphasizing trust, safety, and community coordination.

## Philosophy

RideLoop is **not** a transactional ride-hailing service. It's a community-first, peer-to-peer carpooling platform designed for planned coordination and mutual accountability. The design reflects this through:

- **Modern Trust & Clarity**: Clear information hierarchy with emphasis on verification and safety
- **Calm, High-Legibility**: Optimized for daylight readability in high-glare conditions
- **Safety-Forward**: Visual priority on verification, emergency access, and passenger information

## Quick Start

```tsx
import { theme } from '@/constants/theme';
import { componentStyles } from '@/constants/componentStyles';

// Use theme tokens
<View style={{ backgroundColor: theme.colors.background.DEFAULT }}>
  <Text style={theme.typography.headline.lg}>Welcome</Text>
</View>

// Use pre-built component styles
<View style={componentStyles.card}>
  <Text style={componentStyles.buttonPrimaryText}>Book Ride</Text>
</View>
```

## Colors

### Primary - Deep Midnight Navy (#0F2942)
Used for primary CTAs, headers, navigation, and high-emphasis elements. Provides institutional stability.

```tsx
theme.colors.primary.DEFAULT     // #0F2942 - Main primary color
theme.colors.primary.light       // #314863 - Lighter variant
theme.colors.primary.dark        // #001428 - Darker variant
theme.colors.primary.container   // Container background
```

### Secondary - Emerald Green (#10B981)
Dedicated to trust mechanics: verification badges, confirmations, completed checkpoints.

```tsx
theme.colors.secondary.DEFAULT   // #10B981 - Main secondary
theme.colors.state.success       // Same as secondary
theme.colors.special.verifiedBg  // #ECFDF5 - Badge background
```

### Tertiary - Warm Amber (#F59E0B)
Non-punitive operational notices: seat warnings, detour alerts.

```tsx
theme.colors.tertiary.DEFAULT    // #F59E0B
theme.colors.state.warning       // Same as tertiary
```

### Surface Colors - Light and Airy
Light backgrounds creating a calm, open feel.

```tsx
theme.colors.background.DEFAULT          // #f8f9ff - Main background
theme.colors.surface.containerLowest     // #ffffff - Cards
theme.colors.surface.container           // #e5eeff - Subtle containers
```

### Text Colors
High contrast for readability.

```tsx
theme.colors.text.primary       // #0b1c30 - Main text
theme.colors.text.secondary     // #43474d - Secondary text
theme.colors.text.tertiary      // #64748B - Subtle text
```

## Typography

### Headlines - Plus Jakarta Sans
Friendly, contemporary tone for structural elements.

```tsx
theme.typography.headline.xl    // 32px/40px - Hero headlines
theme.typography.headline.lg    // 24px/32px - Screen titles
theme.typography.headline.md    // 20px/28px - Section headers
theme.typography.headline.sm    // 18px/24px - Subsection headers
```

### Body - Inter
High-density functional data.

```tsx
theme.typography.body.lg        // 16px/24px - Primary content
theme.typography.body.md        // 14px/20px - Secondary content
theme.typography.body.sm        // 12px/16px - Small text
```

### Labels - Inter (Medium-weight)

```tsx
theme.typography.label.lg       // 14px/20px - Button text
theme.typography.label.md       // 12px/16px - Chips, badges
theme.typography.label.sm       // 11px/14px - Micro labels
```

### Numeric - Tabular Figures
For prices, seat counts, timestamps.

```tsx
theme.typography.numeric.lg     // With tabular-nums
theme.typography.numeric.md
theme.typography.numeric.sm
```

## Spacing

```tsx
theme.spacing.xs          // 4px - Tight within components
theme.spacing.sm          // 8px - Related components
theme.spacing.md          // 16px - Independent sections
theme.spacing.lg          // 24px - Large gaps
theme.spacing.xl          // 32px - Extra large

// Semantic
theme.spacing.gutter      // 16px - Screen margins (mobile)
theme.spacing.cardPadding // 16px - Card internal padding
```

## Layout

### Border Radius

```tsx
theme.layout.radius.sm        // 4px - Small elements
theme.layout.radius.md        // 12px - Buttons, inputs
theme.layout.radius.lg        // 16px - Cards
theme.layout.radius.xl        // 24px - Modal tops
theme.layout.radius.full      // 9999px - Pills, badges
```

### Component Heights

```tsx
theme.layout.height.button        // 48px
theme.layout.height.input         // 48px
theme.layout.height.avatar        // 44px
theme.layout.height.chip          // 32px
```

## Elevation

Soft, tinted ambient shadows (not heavy drop-shadows).

```tsx
theme.elevation.level1    // Cards & modules
theme.elevation.level2    // Floating trays
theme.elevation.level3    // Modals & overlays
```

## Component Styles

Pre-built styles for common components:

### Buttons

```tsx
// Primary action
<Pressable style={componentStyles.buttonPrimary}>
  <Text style={componentStyles.buttonPrimaryText}>Request Carpool</Text>
</Pressable>

// Secondary action
<Pressable style={componentStyles.buttonSecondary}>
  <Text style={componentStyles.buttonSecondaryText}>Message Driver</Text>
</Pressable>

// Critical/Safety action
<Pressable style={componentStyles.buttonCritical}>
  <Text style={componentStyles.buttonCriticalText}>Emergency SOS</Text>
</Pressable>
```

### Cards

```tsx
<View style={componentStyles.card}>
  {/* Card content */}
</View>

<View style={componentStyles.cardElevated}>
  {/* Elevated card */}
</View>
```

### Inputs

```tsx
<TextInput 
  style={[
    componentStyles.input,
    isFocused && componentStyles.inputFocused,
    hasError && componentStyles.inputError
  ]}
/>
```

### Chips & Badges

```tsx
// Verified identity badge
<View style={componentStyles.chipVerified}>
  <Icon name="check" />
  <Text style={componentStyles.chipVerifiedText}>Aadhaar Verified</Text>
</View>

// Seat availability
<View style={componentStyles.chipSeat}>
  <Text style={componentStyles.chipSeatText}>3 seats</Text>
</View>

// Low seat warning
<View style={componentStyles.chipSeatLow}>
  <Text style={componentStyles.chipSeatLowText}>Only 1 seat left</Text>
</View>

// Community preference
<View style={componentStyles.chipCommunity}>
  <Text style={componentStyles.chipCommunityText}>Women Co-Travelers Only</Text>
</View>
```

### Route Timeline Nodes

```tsx
// Departure point
<View style={componentStyles.routeNodeDeparture} />

// Waypoint
<View style={componentStyles.routeNodeWaypoint} />

// Destination
<View style={componentStyles.routeNodeDestination} />

// Connector line
<View style={[componentStyles.routeConnector, { height: 40 }]} />
```

## Best Practices

### 1. Use Light Backgrounds
The design system prioritizes light, airy surfaces. Avoid dark themes or heavy backgrounds.

```tsx
// ✅ Good
backgroundColor: theme.colors.background.DEFAULT // #f8f9ff

// ❌ Avoid
backgroundColor: '#000000' // Too dark
```

### 2. Emphasize Verification
Trust mechanics should be visually prominent using emerald green.

```tsx
// ✅ Good - Verified badge
<View style={componentStyles.chipVerified}>
  <Text>Verified</Text>
</View>

// ❌ Avoid - Generic styling
<View style={{ backgroundColor: 'gray' }}>
  <Text>Verified</Text>
</View>
```

### 3. Use Proper Typography Hierarchy

```tsx
// ✅ Good - Clear hierarchy
<Text style={theme.typography.headline.lg}>Find a Ride</Text>
<Text style={theme.typography.body.md}>Browse available carpools</Text>

// ❌ Avoid - No hierarchy
<Text style={{ fontSize: 20 }}>Find a Ride</Text>
<Text style={{ fontSize: 18 }}>Browse available carpools</Text>
```

### 4. Maintain Consistent Spacing

```tsx
// ✅ Good - Using design tokens
<View style={{ gap: theme.spacing.md }}>

// ❌ Avoid - Magic numbers
<View style={{ gap: 15 }}>
```

### 5. Soft Elevation, Not Heavy Shadows

```tsx
// ✅ Good - Subtle elevation
<View style={[componentStyles.card, theme.elevation.level1]}>

// ❌ Avoid - Heavy shadow
<View style={{ shadowOpacity: 0.5, shadowRadius: 20 }}>
```

## Accessibility

- All text meets WCAG AAA contrast requirements
- Minimum touch target: 48px
- Focus indicators use subtle ambient glow
- Screen reader labels required for all interactive elements

## Migration Guide

If you're updating existing components:

1. Replace old color references:
   ```tsx
   // Old
   colors.brand.primary
   
   // New
   theme.colors.primary.DEFAULT
   ```

2. Update typography:
   ```tsx
   // Old
   fontFamily: 'Outfit_600SemiBold'
   fontSize: 18
   
   // New
   ...theme.typography.headline.sm
   ```

3. Use spacing tokens:
   ```tsx
   // Old
   padding: 16
   
   // New
   padding: theme.spacing.md
   ```

4. Apply component styles:
   ```tsx
   // Old
   <View style={{ backgroundColor: '#fff', borderRadius: 12, padding: 16 }}>
   
   // New
   <View style={componentStyles.card}>
   ```

## Resources

- Design Specification: `stitch_rideloop_mobile_ui_ux_design/rideloop_design_system/DESIGN.md`
- Theme Configuration: `constants/theme.ts`
- Component Styles: `constants/componentStyles.ts`
