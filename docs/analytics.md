# GreenCommute pilot analytics

Privacy-conscious product analytics for the closed pilot. The design goal: answer
product questions (conversion, matching, retention) **without** building a profile of
any individual user.

## Privacy model

- **Pseudonymous identity.** Every event stores an opaque `user_id` UUID — never a
  name, email, phone, device id, or IP address. `signup_started` fires before an
  account exists and stores `user_id = null`.
- **Allowlisted properties.** Each event carries only a small, typed, documented set
  of non-identifying attributes (see below). Free text, route labels, addresses,
  contacts, and other users' identifiers are **never** stored.
- **Insert-only for clients.** RLS lets authenticated users append rows with their
  own `user_id` (or `null` pre-auth) and **no select policy exists** — clients can
  never read back events.
- **Aggregates only.** The admin dashboard reads through the `admin_pilot_analytics`
  RPC, which is admin-gated (`is_admin()`) and returns counts and rates only. No
  individual user or raw event is ever exposed to any client, including admins.
- **No cross-referencing.** Events intentionally lack the fields that would let
  analytics join a user to their rides, routes, or counterparts.

## Data flow

```
client services (auth/rides/ratings)  ── trackEvent() ──►  analytics_events (insert, RLS)
identity_verifications triggers       ── server-side  ──►  analytics_events (verification events)
admin dashboard (AdminAnalyticsSection) ── admin_pilot_analytics RPC ──► aggregate JSONB
```

Tracking is fire-and-forget: failures are logged in dev and silently dropped in
production so analytics can never break a product flow.

## Events

| Event                    | When it fires                                          | Properties                          | Tracked by     |
| ------------------------ | ------------------------------------------------------ | ----------------------------------- | -------------- |
| `signup_started`         | OTP requested (email/SMS) for a new contact            | `channel` (`email` \| `phone`)      | client         |
| `signup_completed`       | Profile created via `complete_pilot_profile`           | `roleHint`                          | client         |
| `verification_started`   | Identity verification row created                      | `provider` (in server-side payload) | server trigger |
| `verification_completed` | Identity verification approved (`verified`)            | `provider`                          | server trigger |
| `ride_posted`            | Driver publishes a ride                                | `seats`, `isFree`                   | client         |
| `ride_search`            | Rider executes a search (result set returned)          | `resultCount`                       | client         |
| `ride_viewed`            | Ride preview (driver) or request screen (rider) opened | `context` (`preview` \| `request`)  | client         |
| `ride_request_created`   | Rider sends a seat request                             | —                                   | client         |
| `ride_request_accepted`  | Driver accepts a request                               | —                                   | client         |
| `ride_request_rejected`  | Driver rejects a request                               | —                                   | client         |
| `ride_cancelled`         | Driver cancels a ride                                  | `cancelledBy` (`driver`)            | client         |
| `ride_completed`         | Driver marks a ride completed                          | —                                   | client         |
| `rating_submitted`       | Post-ride rating created                               | `score` (1–5)                       | client         |

Verification events are captured server-side from `identity_verifications` triggers
because approval happens in the admin flow, not on the subject's device.

## Metric definitions

All metrics are computed by `admin_pilot_analytics(p_from, p_to)`; null bounds mean
all time. "Created in period" means `created_at >= p_from AND created_at < p_to`.

| Metric             | Definition                                                                                       | Data source                                                |
| ------------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Registered users   | Profiles created in period                                                                       | `profiles`                                                 |
| Verified users     | Profiles with `verification_status = 'verified'` created in period                               | `profiles`                                                 |
| Active drivers     | Distinct users who posted ≥1 ride in period                                                      | `rides.driver_id`                                          |
| Active riders      | Distinct users who searched or requested a ride in period                                        | `analytics_events` (`ride_search`, `ride_request_created`) |
| Rides posted       | Rides created in period                                                                          | `rides`                                                    |
| Ride requests      | Ride requests created in period                                                                  | `ride_requests`                                            |
| Successful matches | Requests created in period with status `accepted`                                                | `ride_requests`                                            |
| Completed rides    | Rides created in period with status `completed`                                                  | `rides`                                                    |
| Cancellation rate  | Cancelled rides ÷ (cancelled + completed) rides created in period; `null` when no rides resolved | `rides`                                                    |
| Average rating     | Mean score of ratings created in period, excluding moderation-removed ratings; `null` when none  | `ratings` + `rating_reports`                               |
| Repeat users       | Users who engaged in ≥2 distinct rides in period (as driver of a posted ride or accepted rider)  | `rides` + `ride_requests`                                  |
| Driver supply      | Distinct drivers with ≥1 active ride created in period (currently available supply)              | `rides`                                                    |
| Rider demand       | Distinct riders with ≥1 pending or accepted request created in period (currently active demand)  | `ride_requests`                                            |

The dashboard also shows the **event funnel**: counts per event for the period,
mirroring the table above.

## Applying the migration

```bash
npx supabase db reset     # local
npx supabase db push      # linked remote project
```

`supabase/migrations/20260819000000_analytics.sql` is the source of truth for the
`analytics_events` table, the verification triggers, and the `admin_pilot_analytics`
RPC. Keep `types/analytics.ts` and the `analytics_events` / `admin_pilot_analytics`
entries in `types/database.ts` aligned with it.

## Adding an event

1. Add the name to the check constraint in the migration and to `ANALYTICS_EVENTS` in
   `types/analytics.ts`.
2. Add its allowlisted properties to `AnalyticsEventProperties` (keep them typed and
   non-identifying).
3. Call `trackEvent('name', { … })` at the service-layer success point (or add a
   server trigger when the client isn't the actor).
4. Document it in the events table above.
