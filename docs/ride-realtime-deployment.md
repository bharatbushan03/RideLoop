# Real-time ride deployment checklist

## Database

1. Link the target Supabase project and run `npx supabase db push`.
2. Confirm the migration created `ride_pickup_points`, `ride_live_locations`,
   and `ride_notification_events`; `background_jobs` is an existing durable
   queue table reused by this feature.
3. Confirm the `supabase_realtime` publication contains
   `public.ride_live_locations`.
4. Keep RLS enabled. Clients can only read live rows as the assigned driver or
   an accepted rider and cannot write live location rows directly.

## API worker

The Express API starts `api/ride-worker.js` with the existing API process. It
requires the existing server-only variables:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

The service-role key stays in `api/.env`/Render Environment only. The worker
claims jobs through `claim_ride_notification_jobs`, checks current ride and
booking state before emitting a notification, and retries transient failures
with exponential backoff. A stale worker lease is recovered by the next claim.

The existing `send-pushes` Supabase Edge Function still drains `push_queue`.
Schedule it with the project's supported Supabase scheduler/cron mechanism.
Provider acceptance is not device delivery or read state.

## Mobile permissions

- Android declares fine/coarse location and `POST_NOTIFICATIONS` permissions.
- iOS declares the when-in-use location explanation and remote notification
  background mode.
- The current implementation uses MapLibre's foreground location listener on
  the active ride screen. It intentionally does not claim locked-screen GPS
  continuity. Add a reviewed Android foreground service and iOS background
  location capability before enabling that behavior in production.

## Smoke test

1. Create a future ride and accept two rider requests.
2. Verify one pickup point and unique scheduled jobs exist per accepted rider.
3. Start the API with `npm run dev:api` and inspect aggregate worker logs; do
   not log raw coordinates.
4. Start the ride from the driver app, allow location, and verify the rider's
   active ride receives `ride_started` and realtime location updates.
5. Use mocked GPS samples to validate approach, consecutive arrival, and pickup
   confirmation. Geofence entry is never proof of pickup by itself.

## Rollback guidance

Do not edit an applied migration. If the feature must be disabled, stop the API
worker and remove the active ride screen entry from the mobile release. Preserve
the tables until pending jobs are drained or explicitly marked failed. Dropping
pickup/location tables destroys active ride state and requires a separately
reviewed migration.
