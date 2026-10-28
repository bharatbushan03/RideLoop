# GREENCOMMUTE

Closed-pilot MVP for **GREENCOMMUTE**, a carpool app that connects drivers who already have spare seats with riders traveling the same route.

The repo has three apps:

- **Mobile** — React Native app in `src/` and `android/`
- **API** — Express server in `api/`
- **Admin** — Vite web console in `frontend/`

The mobile app and admin console talk to the API. The API uses Supabase for authentication, row-level security, database functions, and persistence. Payments and in-app chat are outside this MVP.

## Stack

- React Native 0.88 (New Architecture, Hermes)
- React Navigation
- TypeScript
- Supabase (PostgreSQL)
- Express API
- TanStack Query and Zustand
- React Native Keychain for session storage
- Amazon Location Service for maps, search, geocoding, and routes, rendered with MapLibre Native

## Project structure

```text
src/                 Mobile screens, navigation, services, and state
  app/               Screen modules
  navigation/        React Navigation stacks and tabs
  components/        Shared UI
  features/          Feature UI
  lib/               Env, Supabase, API client, storage
  services/          Maps, rides, notifications, verification
android/             Android project
api/                 Express API
frontend/            Admin web console
supabase/            Migrations, seed, and local config
docs/                Schema, maps, and verification notes
scripts/             Android runner and verification scripts
```

## Prerequisites

- Node.js 22.13 or newer (Node 24 works)
- npm 10+
- JDK 17, selected through `JAVA_HOME` or Android Studio's Gradle JDK setting
- Android Studio with:
  - Android SDK Platform 37
  - Android SDK Build-Tools 37.0.0
  - NDK 27.1.12297006
- A Supabase project (local CLI or hosted)
- Docker, only if you run Supabase locally

iOS builds need a Mac with Xcode. This README’s device steps are for Android.

## Install

```bash
npm install --legacy-peer-deps
```

`--legacy-peer-deps` is required because the React Native dependency tree contains peer ranges that
are not fully aligned yet.

Create the env files:

```bash
# Windows
copy .env.example .env
copy api\.env.example api\.env
copy frontend\.env.example frontend\.env

# macOS / Linux
cp .env.example .env
cp api/.env.example api/.env
cp frontend/.env.example frontend/.env
```

Then install the API and admin packages:

```bash
npm --prefix api ci
npm --prefix frontend ci
```

## Environment variables

Mobile values live in the root `.env`. They are inlined at build time. Restart Metro after changing them.

| Variable               | Required                | Description                                          |
| ---------------------- | ----------------------- | ---------------------------------------------------- |
| `SUPABASE_URL`         | Yes, for a live backend | Supabase project URL                                 |
| `SUPABASE_ANON_KEY`    | Yes, for a live backend | Supabase anon/public key                             |
| `API_URL`              | Yes                     | API origin, for example `http://localhost:4000`      |
| `AWS_LOCATION_API_KEY` | Yes, for map tiles      | Amazon Location API key                              |
| `AWS_LOCATION_REGION`  | Yes, for map tiles      | AWS Region, such as `us-east-1`                      |
| `AWS_MAP_STYLE_ID`     | Optional                | AWS map style; defaults to `Standard`                |
| `MAPS_USE_MOCK`        | Optional                | `true` uses the mock map provider outside production |
| `APP_ENV`              | Optional                | `development`, `staging`, or `production`            |
| `PILOT_NAME`           | Optional                | Pilot badge label                                    |

A phone cannot reach `localhost` on your computer. Use the computer’s LAN address in `API_URL` when installing on a physical device.

API variables belong only in `api/.env`. The API loads this file explicitly, so it works
whether you start it from the repository root or from the `api` directory:

```text
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
WEB_APP_URL=http://localhost:5173
PORT=4000
DEFAULT_PHONE_COUNTRY_CODE=+1
```

`DEFAULT_PHONE_COUNTRY_CODE` is used only when a user enters a national-format
phone number. Set it to `+91` for an Indian deployment; the existing pilot
keeps `+1` by default for backward compatibility.

Never put `SUPABASE_SERVICE_ROLE_KEY` in the mobile `.env` or `frontend/.env`.

The API process also runs a durable ride-notification worker. It claims due rows
from Supabase `background_jobs`, so reminders survive an API restart. Do not
run a second worker against the same database unless it uses the same claim RPC;
database leases and unique event keys make overlapping workers safe.

Admin variables belong in `frontend/.env`. Leave `VITE_API_URL` empty locally; Vite proxies `/api` to `http://localhost:4000`.

## Supabase

Schema and access control: [`docs/database.md`](docs/database.md).  
Account and offer-ride document verification: [`docs/identity-verification.md`](docs/identity-verification.md).
Maps: [`docs/maps.md`](docs/maps.md).
Real-time ride audit: [`docs/ride-realtime-audit.md`](docs/ride-realtime-audit.md).
Real-time deployment: [`docs/ride-realtime-deployment.md`](docs/ride-realtime-deployment.md).

### Local

```bash
npx supabase start
npx supabase db reset
npx supabase status
```

Copy the API URL and anon key into the root `.env` and `api/.env`. Do not run `supabase/seed.sql` against production.

Local demo accounts from the seed:

| Email                       | Password      | Role hint |
| --------------------------- | ------------- | --------- |
| `driver@greencommute.local` | `password123` | driver    |
| `rider@greencommute.local`  | `password123` | rider     |
| `both@greencommute.local`   | `password123` | both      |

Local OTP mail is captured by Mailpit at `http://127.0.0.1:54324` on the computer running Supabase, not on the phone.

### Hosted

1. Create a project at [supabase.com](https://supabase.com).
2. Copy the project URL and anon key into `.env` and `api/.env`.
3. Copy the service-role key into `api/.env` only.
4. Push migrations:

```bash
npx supabase link --project-ref <your-ref>
npx supabase db push
```

Keep Auth invite-only for the closed pilot.

### Real-time rides

Apply `supabase/migrations/20261026000000_realtime_ride_notifications.sql` with
the normal migration flow. It adds participant-scoped pickup points, one latest
live-location row per active ride, notification idempotency events, and durable
pickup reminder jobs. Accepted requests are backfilled with the ride start as a
safe default pickup; riders can change their pickup before a ride starts.

Tune `organization_mobility_config.ride_notification_config` per organization:

```json
{
  "reminderMinutes": [15, 5],
  "approachMeters": 150,
  "arrivalMeters": 50,
  "destinationMeters": 250,
  "minAccuracyMeters": 100,
  "staleSeconds": 90,
  "consecutiveSamples": 2
}
```

Scheduled notifications are backend-driven. Live GPS publishing currently
requires the driver active-ride screen to be open because this repository does
not yet include a native background-location service.

### First superadmin

There is no public bootstrap endpoint. From the API directory:

```powershell
cd api
$env:SUPERADMIN_EMAIL = 'you@example.com'
$env:SUPERADMIN_PASSWORD = 'use-a-strong-password'
npm run bootstrap:superadmin
```

On macOS or Linux, export `SUPERADMIN_EMAIL` and `SUPERADMIN_PASSWORD` instead. The script reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from `api/.env` and refuses to overwrite an existing admin by default.

## Run

Start the API, Metro, and the admin console in separate terminals.

```bash
npm run dev:api
npm start
npm --prefix frontend run dev
```

The API listens on port 4000. The admin console listens on port 5173.

With a device or emulator connected:

```bash
npm run android
```

`npm run android` builds native code only for that device’s CPU architecture. The first build still compiles Reanimated, Gesture Handler, Screens, and Worklets, so it takes a while. Later builds reuse the Gradle cache.

On Windows, that command maps the repo to a short drive letter so native build paths stay under the Windows 260-character limit. Leave that mapping in place between runs.

When `API_URL` uses `http://localhost:4000`, `npm run android` forwards that port to connected Android devices over USB. For a device that is not connected over USB, use the computer’s LAN address instead, such as `http://10.0.0.12:4000`, and restart Metro.

Other Android commands:

```bash
npm run android:build      # debug APK for the default arm64-v8a ABI
npm run android:release    # release APK for the default arm64-v8a ABI

# Build a different ABI when needed, for example an x86_64 emulator:
cd android
./gradlew assembleDebug -PreactNativeArchitectures=x86_64
```

iOS, on a Mac:

```bash
npm run ios
```

## Mobile app

React Navigation, not Expo Router, owns the screens. Screen modules live under `src/app/`.

Signed-out flow:

| Screen         | Purpose                                                             |
| -------------- | ------------------------------------------------------------------- |
| Sign in        | Default first screen; join with an invite or use email and password |
| Welcome        | Optional pilot intro and sign-in entry                              |
| Enter code     | Verify the one-time code                                            |
| Create profile | Name, contact, role, optional photo                                 |

Signed-in tabs: Home, Find Ride, Offer Ride, and My Rides. Profile, verification, admin review, and account are reachable from those screens and are hidden from the tab bar.

OTP confirms contact ownership. Completing registration automatically verifies the account; offering a ride separately requires platform or organization-admin approval of the vehicle/RC and insurance documents. Sessions are stored with React Native Keychain.

Ride offer, search, requests, notifications, and ride lifecycle calls go through the API. The mobile client still uses Supabase for session persistence, token exchange, and avatar storage.

Check the auth wiring locally with:

```bash
node scripts/verify-auth.mjs
```

## Admin console

Sign in at `http://localhost:5173` with an existing user whose role is `admin` or `moderator`. Login is email and password through `/api/admin/auth/login`. The console does not create users. New organization admins are invited, and an operator must set their password before they can sign in.

More detail is in [`frontend/src/README.md`](frontend/src/README.md).

## Development commands

```bash
npm start                 # Metro
npm run android           # install the debug app on a connected device
npm run dev:api           # API with file watch
npm test                  # mobile unit tests
npm run lint
npm run lint:fix
npm run format
npm run format:check
npm run typecheck

npm --prefix api test
npm --prefix api run dev
npm --prefix frontend run dev
npm --prefix frontend run build
```

## Security

- Do not commit real `.env` files.
- The service-role key stays on the API host.
- Scope the Amazon Location API key to the map and location actions the app uses.
