# AGENTS - RideLoop

This file compiles high-signal guidance for OpenCode agents working in this repo. Every claim is verified from repo config or source.

## Commands

| Command                | What it does                                                           |
| ---------------------- | ---------------------------------------------------------------------- |
| `npm test`             | Run Jest tests (matches `**/*.test.ts`, `testEnvironment: node`)       |
| `npm run lint`         | Run ESLint (ignores dist, android, ios, supabase temp, scripts, build) |
| `npm run lint:fix`     | ESLint with `--fix`                                                    |
| `npm run format`       | Prettier write over all files                                          |
| `npm run format:check` | Prettier check only (exits non-zero if dirty)                          |
| `npm run typecheck`    | `tsc --noEmit` with strict config                                      |
| `npm start`            | Start Metro bundler                                                    |
| `npm run web`          | Run web version of the app                                             |

## Test setup

- All tests use **mock Supabase clients** — no production data dependency
- Tests live in `__tests__/` and match `**/*.test.ts`
- Each test file creates its own in-memory supabase mock in `beforeEach`
- To run a single test: `npx jest --testPathPattern=<filename>`
- Test environment is `node` (jsdom not configured)
- Mock supabase pattern: create `supabase` object with `from()`, `rpc()`, `auth()`, `storage` in `beforeEach`

## Environment

- Copy `.env.example` to `.env` and fill in values
- Required `.env` vars: `SUPABASE_URL`, `SUPABASE_ANON_KEY`
- Client env vars are inlined at build time by Babel (`babel.config.js` `inline-client-env` plugin)
- **Restart Metro after changing `.env`** — Babel inlines only on fresh transform
- `APP_ENV` defaults to `development`; `PILOT_NAME` defaults to `RideLoop Closed Pilot`
- `MAPS_USE_MOCK=true` forces mock Maps provider in dev (disabled in production)
- Env vars accessed via `import { env } from '@/lib/env'` and `env.isConfigured`

## Supabase local dev

```bash
npx supabase start       # Start local Postgres + Auth + API
npx supabase db reset    # Apply migrations + local seed data
npx supabase status      # Copy API URL + anon key into .env
```

- Migrations live in `supabase/` directory
- Core tables: `profiles`, `rides`, `ride_requests`, `ratings`, `public_profiles` view
- **Do not** run `supabase/seed.sql` against production
- Local Supabase does not deliver email to real inboxes; Mailpit captures at `http://127.0.0.1:54324` on the machine running `supabase start`

## Navigation & routing

- Expo Router drives routing from `app/` directory
- Auth routes: `/(auth)/welcome`, `/(auth)/sign-in`, `/(auth)/enter-otp`, `/(auth)/create-profile`
- Tab routes: `/(tabs)/account`, plus ride/feature routes
- `@/` alias maps to `./` (tsconfig `paths` + babel `module-resolver` alias)
- Screens are `.tsx` files under `src/app/`

## Code quality constraints

- ESLint: `no-console` allows `warn` and `error` only; `no-unused-vars` is **off**; `react-hooks/exhaustive-deps` is `warn`
- Prettier formats entire `.` by default; check with `npm run format:check`
- TypeScript strict mode: `tsconfig.json` has `strict: true`, `noImplicitAny: true`, `strictNullChecks: true`, etc.
- `noUnusedLocals` and `noUnusedParameters` are `true`
- `skipLibCheck: true` — don't type-check `.d.ts` libs
- `resolveJsonModule: true`, `exactOptionalPropertyTypes: false`
- ESLint config extends `@react-native/eslint-config` + `eslint-config-prettier`
- `@babel/plugin-transform-private-methods` and `@babel/plugin-transform-private-property-in-object` use `loose: true`

## Project structure

- `src/app/` — phone screens
- `src/components/ui/` — design system primitives (Button, Input, Card, LoadingState, EmptyState, ErrorState, Badge)
- `src/features/` — feature UI (admin, auth, home, profile, ratings, rides, safety, verification)
- `src/lib/` — env, Supabase client, providers, query client, storage
- `src/services/` — maps, notifications, pilot integrations
- `src/types/` — TypeScript types
- `src/constants/` — theme tokens and app constants
- `src/__tests__/` — Jest tests with mock Supabase
- `api/` — deployable backend
- `frontend/` — admin site
- `supabase/` — database migrations

## Auth flow

- Sessions persist via **Expo Secure Store** (`lib/storage.ts` — uses `react-native-keychain` on native, in-memory on web)
- Unauthenticated users redirected to auth flow
- Authenticated users with incomplete profiles redirected to `Create Profile`
- OTP via Supabase Auth (phone or email)
- Local OTP emails appear in Mailpit at `http://127.0.0.1:54324`

## Dev build flow

- New Architecture enabled; development builds most accurate
- EAS CLI: `eas login` then `npm run dev:configure`
- iOS: `cd ios && pod install && cd ..`
- Android: `cd android && ./gradlew assembleDebug && cd ..`
- Without Expo Go: `npm run dev:run-android` or `npm run dev:run-ios`
- CLI direct runs: `npm run cli:run-android` / `npm run cli:run-ios`
