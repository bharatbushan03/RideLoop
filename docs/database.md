# GreenCommute database schema & security model

Closed-pilot PostgreSQL schema for Supabase. Payments and chat are intentionally out of scope; matching, impact, lifecycle review, and rewards are documented in `docs/upgrade-features.md` and layered on through additive migrations.

## Applying migrations

```bash
# Start local Supabase (Docker required)
npx supabase start

# Reset DB: apply all migrations + local seed
npx supabase db reset

# Or push migrations to a linked remote project
npx supabase db push
```

Migrations live in `supabase/migrations/` and are the source of truth. Do not create production tables by hand in the dashboard.

Local-only demo rows are in `supabase/seed.sql` (enabled via `[db.seed]` in `supabase/config.toml`). **Never run the seed against production.**

### Local demo accounts (seed)

| Email                   | Password      | Role hint |
| ----------------------- | ------------- | --------- |
| `driver@greencommute.local` | `password123` | driver    |
| `rider@greencommute.local`  | `password123` | rider     |
| `both@greencommute.local`   | `password123` | both      |

## Entity overview

```text
auth.users 1──1 profiles
profiles   1──* rides            (as driver)
profiles   1──* ride_requests    (as rider)
rides      1──* ride_requests
rides      1──* ratings
profiles   1──* ratings          (as rater / ratee)
profiles   1──* analytics_events (pseudonymous, on delete set null)
```

### `profiles`

| Column                                      | Notes                                                          |
| ------------------------------------------- | -------------------------------------------------------------- |
| `id`                                        | PK, FK → `auth.users`                                          |
| `full_name`, `phone`, `email`, `avatar_url` | Contact / display                                              |
| `role_hint`                                 | `driver` \| `rider` \| `both`                                  |
| `verification_status`                       | **Private** — not in public views                              |
| `rating_avg`, `rating_count`                | Maintained by trigger from `ratings`                           |
| `account_status`                            | `invited` \| `active` \| `suspended` \| `banned` (**private**) |
| `pilot_cohort`                              | Optional closed-pilot cohort label                             |
| `created_at`, `updated_at`                  | UTC timestamps                                                 |

Created automatically by `handle_new_user` on `auth.users` insert.

### `public_profiles` (view)

Safe projection for browsing: `id`, `full_name`, `avatar_url`, `role_hint`, `rating_avg`, `rating_count` for **active** accounts only. Omits phone, email, verification, and account status.

### `rides`

Driver-offered A→B trips with geo labels, departure time, seats, optional `price_per_km`, `is_free`, and status `active` \| `completed` \| `cancelled`.

Constraints include non-negative seats, lat/lng ranges, and free rides requiring null price.

### `ride_requests`

Rider seat requests: `pending` \| `accepted` \| `rejected` \| `cancelled`.

- Unique partial index blocks duplicate **active** requests (`pending`/`accepted`) per `(ride_id, rider_id)`.
- Triggers prevent driver self-requests and keep `seats_available` in sync on accept / un-accept.

### `ratings`

Post-trip scores `1..5` with optional comment.

- No self-ratings (`rater_id <> ratee_id`).
- Insert allowed only when ride `status = completed` and parties participated (driver ↔ accepted rider).
- One rating per `(ride_id, rater_id)`.
- Aggregates refresh on the ratee’s profile.

### `analytics_events`

Pseudonymous product events for pilot analytics (see `docs/analytics.md` for events, metric definitions, and the privacy model). Columns: `event_name` (13-value allowlist), `user_id` (opaque UUID, `null` pre-signup), `properties` (typed, non-identifying attributes only), `created_at`.

### Real-time ride tables

The additive migration `20261026000000_realtime_ride_notifications.sql` adds:

- **`ride_pickup_points`** — one row per accepted `(ride, request)` with the
  rider's private pickup coordinates, scheduled UTC pickup time, pickup state,
  geofence sample counters, and confirmation timestamps. It cascades with the
  ride/request and is readable only by the assigned driver or accepted rider.
- **`ride_live_locations`** — one latest location row per active ride. It has
  sequence and freshness metadata for out-of-order protection and is deleted
  when a ride is completed or cancelled. It is not a location history table.
- **`ride_notification_events`** — an idempotency ledger keyed by event key for
  scheduled reminders, approach/arrival, start, and destination notifications.
  It contains no route labels or contact data and follows the ride retention
  policy.
- **`background_jobs`** (existing table reused) — durable pickup reminder jobs
  with payloads, leases, attempts, retry time, and terminal status. Obsolete
  jobs are safely marked succeeded when a ride is cancelled, a booking leaves,
  or a pickup time is rescheduled.

The live-location row is intentionally short-lived. If a future safety feature
needs historical traces, create a separately reviewed retention policy rather
than extending this table into indefinite precise-location storage.

## Row Level Security

All client-visible tables have RLS enabled; service-only queues and ledgers are
also protected and granted only to the API/Edge Function service role.

| Table              | Select                                               | Insert                                 | Update                                              | Delete                 |
| ------------------ | ---------------------------------------------------- | -------------------------------------- | --------------------------------------------------- | ---------------------- |
| `profiles`         | Own row only                                         | Auth trigger only                      | Own row; private fields frozen for `authenticated`  | —                      |
| `rides`            | Own, active (active drivers), or rides you requested | Own as active driver                   | Own                                                 | Own (active/cancelled) |
| `ride_requests`    | Rider or ride’s driver                               | Own as `pending`                       | Rider → `cancelled`; driver → `accepted`/`rejected` | —                      |
| `ratings`          | Participants                                         | Own as `rater_id`                      | —                                                   | —                      |
| `analytics_events` | **No select policy — invisible to clients**          | Own (`user_id` must be self or `null`) | —                                                   | —                      |

Helpers:

- `is_ride_driver(ride_id)`
- `is_active_account(user_id?)`

Clients cannot update/delete ratings or change another user’s `rating_*`, `verification_status`, or `account_status` (enforced by `protect_profile_private_fields`).

`analytics_events` reads happen only via the admin-gated `admin_pilot_analytics` RPC (aggregates, no individual rows) and `service_role`. Identity verification start/approval events are captured server-side by `analytics_track_verification_event` on `identity_verifications`.

## Indexes (high level)

- `profiles(account_status)`, `profiles(role_hint)`, `profiles(rating_avg desc)`
- `rides(driver_id)`, `rides(status)`, `rides(departure_time)`, partial active departure, start/end geo
- `ride_requests(ride_id, rider_id)` unique active; status indexes
- `ratings(ride_id, rater_id)` unique; rater/ratee indexes
- `analytics_events(event_name, created_at)`, `analytics_events(user_id, created_at)`

## App wiring

Point `.env` at local Supabase after `supabase start`:

```bash
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=<anon key from supabase start>
```

TypeScript types live in `types/database.ts` and should stay aligned with these migrations.
