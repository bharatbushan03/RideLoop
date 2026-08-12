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
- Expo Go (device/simulator) or Android/iOS tooling for native runs
- A Supabase project (local via CLI or hosted)

## Install

```bash
npm install
cp .env.example .env
```

Fill in `.env` with your keys (see below).

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Yes (for live API) | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Yes (for live API) | Supabase anon/public key |
| `EXPO_PUBLIC_AZURE_MAPS_KEY` | Production | Azure Maps subscription key — restrict in Azure Portal |
| `EXPO_PUBLIC_MAPS_USE_MOCK` | Optional | `true` to use mock provider in dev (disabled in production) |
| `EXPO_PUBLIC_APP_ENV` | Optional | `development` \| `staging` \| `production` |
| `EXPO_PUBLIC_PILOT_NAME` | Optional | Pilot badge label |

Expo only exposes variables prefixed with `EXPO_PUBLIC_` to the client bundle. Restart Metro after changing `.env`.

The app boots with placeholder Supabase values so the shell can run before credentials are ready. Profile/API calls stay inactive until real keys are set.

## Supabase setup

Full schema and RLS documentation: [`docs/database.md`](docs/database.md).  
Identity verification: [`docs/identity-verification.md`](docs/identity-verification.md).  
Maps & location selection: [`docs/maps.md`](docs/maps.md).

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

```bash
npm start
```

Then press:

- `a` — Android
- `i` — iOS (macOS)
- `w` — web

Or:

```bash
npm run android
npm run ios
npm run web
```

### Expo Go SDK 57 (important)

This project uses **Expo SDK 57**. The Play Store / App Store Expo Go build is still on SDK 56 or earlier, so scanning the QR code with the store version shows:

> Project is incompatible with this version of Expo Go

**Fix options (pick one):**

1. **Web (fastest)** — `npm run web`
2. **Android device** — Install SDK 57 Expo Go (not Play Store):
   - Open [expo.dev/go](https://expo.dev/go) → SDK 57 → Android → Install  
   - Or run `npm run expo-go:android` and sideload the APK  
   - Direct APK: [Expo Go 57.0.3](https://github.com/expo/expo-go-releases/releases/download/Expo-Go-57.0.3/Expo-Go-57.0.3.apk)
3. **Android emulator** — `npm run android` (CLI installs matching Expo Go)
4. **Development build** — for production-like native testing

Check compatibility: `npm run expo:compat`

## Development commands

```bash
npm start          # Expo dev server
npm run lint       # ESLint
npm run lint:fix   # ESLint --fix
npm run format     # Prettier write
npm run typecheck  # TypeScript --noEmit
npm run web        # Web target
npx supabase start # Local Postgres + Auth + API
npx supabase db reset
```

## Authentication (closed pilot)

Phone/email OTP via Supabase Auth with Expo Router guards.

| Screen | Route | Purpose |
|---|---|---|
| Welcome | `/(auth)/welcome` | Pilot intro + sign in entry |
| Sign In | `/(auth)/sign-in` | Request OTP (phone or email) |
| Enter OTP | `/(auth)/enter-otp` | Verify one-time code |
| Create Profile | `/(auth)/create-profile` | Name, contact, role hint, optional photo |
| Account | `/(tabs)/account` | Status, verification banners, logout |

**Authentication vs identity verification**

- OTP confirms contact ownership: *"Your contact information has been verified."*
- Identity verification is separate (`verification_status` on profile): *"Your identity has been verified."*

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

## Roadmap (out of scope here)

- Route / seat matching
- Payments & cost sharing
- In-app chat
- Background / identity checks
- Public unrestricted ride-hailing
