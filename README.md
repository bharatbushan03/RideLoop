# RideLoop

Closed-pilot MVP shell for **RideLoop** — a carpool-matching app that connects:

1. **Drivers** already traveling A → B with spare seats
2. **Riders** looking for a seat along the same route

This repository is intentionally limited to foundations: Expo Router app shell, design system, Supabase client, secure session storage, React Query, Zustand, Azure Maps abstraction, and notifications plumbing.

**Not included yet:** ride matching, payments, chat, or background checks.

## Stack

- React Native + Expo (SDK 57)
- TypeScript (strict)
- Expo Router
- Supabase (PostgreSQL)
- TanStack Query
- Zustand
- Expo Secure Store
- Expo Notifications
- Azure Maps service abstraction

## Project structure

```text
app/                 # Expo Router screens
components/          # Shared UI + layout
  ui/                # Design system primitives
  layout/
features/            # Feature-oriented UI modules
lib/                 # Env, Supabase, providers, query client
services/            # Maps + notifications integrations
hooks/
stores/
types/
constants/           # Theme tokens + app constants
utils/
supabase/            # Migrations, seed, local config
docs/                # Schema & security docs
```

## Prerequisites

- Node.js 20+ (22 recommended)
- npm 10+
- Docker (for local Supabase)
- Android/iOS development tooling for CLI builds
  - **Android**: Android Studio with SDK 34.0.0
  - **iOS**: Xcode 15.0+ with CocoaPods (Mac only)
- EAS CLI: `npm install -g eas-cli` (for development builds)
- A Supabase project (local via CLI or hosted)

## Install

```bash
npm install
cp .env.example .env
```

Fill in `.env` with your keys (see below).

## Environment variables

| Variable                        | Required           | Description                                                 |
| ------------------------------- | ------------------ | ----------------------------------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL`      | Yes (for live API) | Supabase project URL                                        |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Yes (for live API) | Supabase anon/public key                                    |
| `EXPO_PUBLIC_AZURE_MAPS_KEY`    | Production         | Azure Maps subscription key — restrict in Azure Portal      |
| `EXPO_PUBLIC_MAPS_USE_MOCK`     | Optional           | `true` to use mock provider in dev (disabled in production) |
| `EXPO_PUBLIC_APP_ENV`           | Optional           | `development` \| `staging` \| `production`                  |
| `EXPO_PUBLIC_PILOT_NAME`        | Optional           | Pilot badge label                                           |

Expo only exposes variables prefixed with `EXPO_PUBLIC_` to the client bundle. Restart Metro after changing `.env`.

The app boots with placeholder Supabase values so the shell can run before credentials are ready. Profile/API calls stay inactive until real keys are set.

## Supabase setup

Full schema and RLS documentation: [`docs/database.md`](docs/database.md).  
Identity verification: [`docs/identity-verification.md`](docs/identity-verification.md).  
Maps & location selection: [`docs/maps.md`](docs/maps.md).

### Local Development (CLI Approach)

For production-like native development:

```bash
# Start development build on connected device/emulator
npm run dev:run-android
# or
npm run dev:run-ios

# Run directly with React Native CLI
npm run cli:run-android
# or
npm run cli:run-ios
```

### Local (recommended for development)

```bash
npx supabase start
npx supabase db reset   # applies migrations + local seed
npx supabase status     # copy API URL + anon key into .env
```

### Hosted project

1. Create a project at [https://supabase.com](https://supabase.com).
2. Copy **Project URL** and **anon public** key into `.env`.
3. Link and push migrations:

```bash
npx supabase link --project-ref <your-ref>
npx supabase db push
```

Do **not** run `supabase/seed.sql` against production.

Core tables: `profiles`, `rides`, `ride_requests`, `ratings`, plus `public_profiles` view.

4. Keep Auth invite-only for the closed pilot (disable open sign-ups in Supabase Auth settings).

## Run

### Development Builds (Recommended)

For production-like native development:

```bash
# Start Metro bundler
npm start
```

Then press:

- `a` — Start development build on Android device/emulator
- `i` — Start development build on iOS device/simulator (requires Mac)

Or directly run development builds without Expo Go:

```bash
# Android development build
npm run dev:run-android

# iOS development build
npm run dev:run-ios

# Direct React Native CLI runs (bypasses Expo Go entirely)
npm run cli:run-android
npm run cli:run-ios
```

### Local Development Flags

```bash
npm start -- --host lan  # Project for LAN debugging
npm run android -- --variant debug
npm run ios -- --configuration Debug
npm run web  # Web version for quick testing
```

### Production Builds

```bash
# Preview builds (fast, for testing)
npm run build:preview
npm run build:preview-android

# Production builds (release-ready)
npm run build:ios
npm run build:android
```

**Note:** This is an Expo SDK 57 project with New Architecture enabled. Development builds provide the most accurate native performance and API support compared to Expo Go.

## Development commands

```bash
# Configuration and setup
npm run dev:install        # Install missing Expo dependencies
npm run dev:configure      # Configure EAS builds

# Development lifecycle
npm start                  # Start Metro bundler
npm run dev:run-android    # Build and run Android dev build
npm run dev:run-ios        # Build and run iOS dev build (Mac)
npm run cli:run-android    # Direct React Native CLI for Android
npm run cli:run-ios        # Direct React Native CLI for iOS (Mac)
npm run web                # Run web version

# Code quality
npm run lint               # ESLint
npm run lint:fix           # ESLint --fix
npm run format             # Prettier write
npm run format:check       # Prettier check
npm run typecheck          # TypeScript --noEmit

# Supabase local setup
npx supabase start         # Local Postgres + Auth + API
npx supabase db reset      # Apply migrations + seed data
npx supabase status        # Copy API credentials
```

## Authentication (closed pilot)

Phone/email OTP via Supabase Auth with Expo Router guards.

| Screen         | Route                    | Purpose                                  |
| -------------- | ------------------------ | ---------------------------------------- |
| Welcome        | `/(auth)/welcome`        | Pilot intro + sign in entry              |
| Sign In        | `/(auth)/sign-in`        | Request OTP (phone or email)             |
| Enter OTP      | `/(auth)/enter-otp`      | Verify one-time code                     |
| Create Profile | `/(auth)/create-profile` | Name, contact, role hint, optional photo |
| Account        | `/(tabs)/account`        | Status, verification banners, logout     |

**Authentication vs identity verification**

- OTP confirms contact ownership: _"Your contact information has been verified."_
- Identity verification is separate (`verification_status` on profile): _"Your identity has been verified."_

Sessions persist via Expo Secure Store. Unauthenticated users are redirected to the auth flow; authenticated users with incomplete profiles go to Create Profile.

Verify locally:

```bash
node scripts/verify-auth.mjs
```

Local OTP emails appear in Mailpit: `http://127.0.0.1:54324` (on your **computer**, not the phone).

**Important:** Local Supabase does not deliver email to real inboxes. Mailpit only captures messages on the machine running `supabase start`. Open that URL in a desktop browser to copy the 6-digit code into the app.

Phone testing without Twilio: use `+1 555 000 9999` with OTP `123456`.

## Design system

Tokens live under `constants/` (`colors`, `typography`, `spacing` / radius).  
Reusable primitives live under `components/ui/`:

- Button, Input, Card
- LoadingState, EmptyState, ErrorState
- Badge

## Security notes

- Auth session persistence uses **Expo Secure Store** on native (`lib/storage.ts`).
- Do not commit real `.env` values.
- Prefer server-side Maps calls for production; the current Maps service is an abstraction with a safe stub for the pilot shell.

## CLI-Based Development

This project now supports native development builds rather than requiring Expo Go. To prepare for development builds:

```bash
# Login to EAS
eas login

# Configure project for native builds
npm run dev:configure

# After needed, run pod install for iOS
cd ios && pod install && cd ..

# Install Android dependencies
cd android && ./gradlew assembleDebug && cd ..
```

**Important CLI Development Notes:**

- Development builds (via `dev:run-android` / `dev:run-ios`) provide the most accurate native experience.
- No need to install Expo Go for actual development work.
- The CLI approach is faster for hot reload and uses new architecture features.
- Always test on physical devices or emulators, not just web browser.

## Roadmap (out of scope here)

- Route / seat matching
- Payments & cost sharing
- In-app chat
- Background / identity checks
- Public unrestricted ride-hailing
