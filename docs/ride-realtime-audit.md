# GreenCommute real-time ride audit

Audited on **October 26, 2026** before implementing the real-time ride flow.

## Existing stack

- **Mobile:** React Native 0.88, TypeScript, React Navigation 7, TanStack Query, Zustand, MapLibre Native.
- **Backend:** Node.js 20+ Express 5 API in `api/`, authenticated with Supabase access tokens.
- **Database/auth:** Supabase PostgreSQL and Supabase Auth. Row Level Security is the client-side data boundary; the API also performs explicit participant checks.
- **Maps:** Amazon Location Service for search and route estimates, rendered through MapLibre Native. The current provider returns distance/duration summaries and does not expose turn-by-turn instructions.
- **Notifications:** `app_notifications`, `notification_preferences`, `push_tokens`, and `push_queue` tables. `notify_user()` creates in-app records and queue rows. The `send-pushes` Edge Function drains the queue through the existing Expo Push endpoint.
- **Realtime:** No ride-scoped realtime stream or live location table existed. Ride screens relied on polling/query invalidation.
- **Location:** MapLibre `LocationManager` supports permission requests, current position, and foreground listeners. No background location service or foreground service was installed.
- **Ride lifecycle:** `active -> in_progress -> completed` or `active -> cancelled`, with accepted rider requests. Pickup state was not modeled separately.
- **Durable jobs:** The existing mobility migrations already provide `background_jobs`, but no worker or ride notification jobs used it.

## Gaps addressed by this feature

1. Add per-rider pickup points and pickup status without replacing `rides` or `ride_requests`.
2. Add durable, idempotent pickup notification events and jobs for 15-minute, 5-minute, and scheduled-time reminders.
3. Add backend-validated live driver location storage, participant-scoped RLS, sequence/freshness checks, and geofence arrival processing.
4. Add participant-only live ride APIs, pickup confirmation, and notification history/deep-link support.
5. Add a small API worker that claims due jobs from `background_jobs` and retries transient failures with exponential backoff.
6. Add a mobile active ride screen. It uses foreground MapLibre location updates for the driver, Supabase Realtime for authorized live updates, and an external turn-by-turn navigation handoff because the existing Amazon Location integration is route-summary-only.

## Deliberate limitations

- The current repository has no native background-location dependency. The driver location publisher is foreground-safe and stops when the active navigation screen is unmounted. Scheduled and lifecycle notifications remain backend-driven when the app is backgrounded or locked. A production deployment that requires continuous driver tracking with a locked screen must add and configure a reviewed Android foreground service and iOS background-location implementation; this change does not bypass OS privacy controls.
- Push acceptance is recorded by the existing queue/Edge Function boundary. A provider acceptance is not reported as device delivery or read state.
- The existing push provider boundary is retained to avoid introducing a second vendor or credential path. Provider credentials remain server-side in Supabase Edge Functions.
