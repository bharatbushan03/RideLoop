---
name: RideLoop Design System
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#43474d'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#74777e'
  outline-variant: '#c3c6ce'
  surface-tint: '#49607c'
  primary: '#001428'
  on-primary: '#ffffff'
  primary-container: '#0f2942'
  on-primary-container: '#7991af'
  inverse-primary: '#b0c9e8'
  secondary: '#006c49'
  on-secondary: '#ffffff'
  secondary-container: '#6cf8bb'
  on-secondary-container: '#00714d'
  tertiary: '#1f1000'
  on-tertiary: '#ffffff'
  tertiary-container: '#3b2200'
  on-tertiary-container: '#c77f00'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d1e4ff'
  primary-fixed-dim: '#b0c9e8'
  on-primary-fixed: '#011d35'
  on-primary-fixed-variant: '#314863'
  secondary-fixed: '#6ffbbe'
  secondary-fixed-dim: '#4edea3'
  on-secondary-fixed: '#002113'
  on-secondary-fixed-variant: '#005236'
  tertiary-fixed: '#ffddb8'
  tertiary-fixed-dim: '#ffb95f'
  on-tertiary-fixed: '#2a1700'
  on-tertiary-fixed-variant: '#653e00'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  headline-xl:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style
This design system defines a community-first, peer-to-peer route sharing platform tailored for northern Indian urban and intercity corridors (Jammu, Srinagar, Delhi, Chandigarh, Amritsar). Crucially, this interface must not resemble a transactional, high-stress taxi or on-demand ride-hailing product. It embodies planned coordination, mutual accountability, shared cost efficiency, and collective safety.

The aesthetic philosophy centers on **Modern Trust & Clarity**:
- **Reliable and Grounded:** Clear information architecture emphasizing mutual rider-driver profiles, organization badges (university/corporate affiliations), Aadhaar/Govt ID verification, and clear mutual stops.
- **Calm, High-Legibility Canvas:** Minimalist daylight readability under high-glare ambient conditions with deep navy structures anchoring key actions.
- **Safety-Forward:** Visual weight is consistently prioritized toward verification markers, verified route deviations, emergency/SOS quick-access chips, and passenger counts rather than dynamic surge meters or aggressive booking timers.

## Colors
The palette balances institutional integrity with crisp community cues.

- **Primary (`#0F2942`)**: Deep Midnight Navy. Anchors primary CTAs, top navigation headers, primary route paths, and high-emphasis profile identifiers. It provides the visual stability of an established utility.
- **Secondary (`#10B981`)**: Emerald Green. Dedicated strictly to affirmative trust mechanics: Aadhaar/Govt verified badges, accepted match confirmations, verified vehicle checks, and completed milestone checkpoints along a corridor.
- **Tertiary (`#F59E0B`)**: Warm Amber. Reserved for non-punitive operational notices: remaining seat warnings ("Only 1 seat left"), detour alerts, and transit coordination buffers.
- **Neutral (`#64748B` slate base on `#F8FAFC` canvas)**: Eliminates pure #000000 harshness while ensuring WCAG AAA compliant text contrast. Structural borders leverage `#E2E8F0` for subtle card separation without visual noise.

## Typography
The system deploys **Plus Jakarta Sans** for headlines and structural landmarks, lending a friendly, contemporary, and approachable tone that reinforces community coordination. **Inter** handles high-density functional data: stopover timelines, vehicle registration details, co-traveler verification summaries, and contextual disclaimers.

- All numeric data displaying cost share (e.g., ₹ values), seat tallies, and pickup timestamps must use tabular figure alignment (`tnum`).
- Route stops along intercity legs (e.g., "Kashmere Gate ➔ Ambala Cantt ➔ Sector 17") use `headline-sm` with `label-md` metadata directly underneath for rapid visual parsing during rapid mobile interactions.

## Layout & Spacing
A fluid 4-column layout is standard on mobile displays (360px–430px wide), scaling to 8 columns on tablets and 12 columns on desktop web matching screens.

- **Screen Margins:** Fixed at `margin` (`1rem` / 16px) on mobile viewports to maximize data density while preserving tap ergonomics. Expands to `2rem` on viewports wider than 768px.
- **Rhythm Rules:** Vertical stacking relies on `space-md` (16px) between independent route-offering cards. Sub-sections within a match card (such as driver bio, verification pills, and route breakdown) rely on `space-sm` (8px) and `space-xs` (4px).
- **Edge Containment:** Bottom navigation bars, persistent safety trays, and checkout/offer floating bars observe safe-area hardware insets plus an explicit `space-md` baseline pad.

## Elevation & Depth
Depth avoids heavy dropshadows to prevent an artificial or congested interface. Elevation is achieved through soft, tinted ambient occlusion and structural borders:

- **Level 0 (Canvas):** Base background `#F8FAFC` flat.
- **Level 1 (Cards & Modules):** Pure white `#FFFFFF` surface enclosed by a subtle 1px border of `#E2E8F0`, accented with an ambient shadow: `0 1px 3px 0 rgba(15, 41, 66, 0.04), 0 1px 2px -1px rgba(15, 41, 66, 0.02)`.
- **Level 2 (Interactive Floating Trays & Active Route Trackers):** `#FFFFFF` surface with `0 4px 6px -1px rgba(15, 41, 66, 0.07), 0 2px 4px -2px rgba(15, 41, 66, 0.05)`, edged with a `#E2E8F0` border.
- **Level 3 (Modals & Safety Overlays):** `#FFFFFF` surface with `0 20px 25px -5px rgba(15, 41, 66, 0.12), 0 8px 10px -6px rgba(15, 41, 66, 0.08)`.

## Shapes
The design adopts a generous, welcoming curvature (`roundedness: 2`), projecting an inviting, community-first ethos rather than rigid enterprise bureaucracy.

- **Standard Cards:** `1rem` (16px / `rounded-lg`) border radius. Outer boundaries soft yet disciplined.
- **Modal Dialogs & Safety Sheets:** `1.5rem` (24px / `rounded-xl`) top radius for intuitive upward swipe dismissibility.
- **Interactive Badges & CTAs:** Fully rounded pill silhouettes (`9999px`) for status pills, identity badges, and vehicle capacity indicators, distinguishing actionable metadata from rectangular layout blocks.

## Components

### Buttons
- **Primary Action (Request Carpool / Publish Loop):** Solid `#0F2942` background, text `#FFFFFF`, font `label-lg`, height 48px, radius `0.75rem`. Subtle active compression (`scale(0.98)`).
- **Secondary Action (Message Driver / Modify Stops):** `#F1F5F9` background, `#0F2942` text, 1px `#E2E8F0` border, height 48px.
- **Critical Safety (Emergency SOS / Live Share):** `#FEF2F2` background, `#DC2626` text and border, height 44px with a prominent shield/share icon.

### Chips & Badges
- **Verified Identity:** `#ECFDF5` emerald background with `#047857` text, embedded with a 14px checkmark icon (`label-sm`).
- **Seat Availability:** `#F8FAFC` background with `#0F2942` text, bordered by `#CBD5E1`. If only 1 seat remains, auto-shift to `#FFFBEB` background with `#B45309` text.
- **Gender / Community Preferences (e.g., "Women Co-Travelers Only"):** `#F5F3FF` lavender background, `#6D28D9` text.

### Route Timeline Node
- Displays departure, intermediate pickups, and destination in vertical chain:
  - Departure: 10px filled `#0F2942` dot.
  - Waypoints: 8px ring `#64748B` with white center connected by a 2px dotted `#CBD5E1` vertical guide.
  - Final Drop: 10px solid `#10B981` square.

### Input Fields
- Minimum target height 48px, background `#FFFFFF`, border 1.5px solid `#E2E8F0`, radius `0.75rem`.
- Focus state: Border transitions to `#0F2942` with an ambient glow of `0 0 0 3px rgba(15, 41, 66, 0.08)`. Placeholder text in `#94A3B8`.

### Carpool Match Cards
- Container: Background `#FFFFFF`, border 1px solid `#E2E8F0`, padding `1rem`, radius `1rem`.
- Header: Profile thumbnail (44px circle) with overlapping micro-badge for Govt ID verification, driver name, ratings count, and community workplace/college tag.
- Center: Integrated Route Timeline Node with departure time displayed in bold tabular numbers.
- Footer: Seat share contribution rate (₹XX per seat) alongside "View Loop Details" button.