# RideLoop performance investigation

Date: 2026-10-26  
Baseline revision: `806fd3c` (`fix: notification feature adjusted`)  
Environment: Windows, Node/npm from the repository toolchain, local API on `127.0.0.1:4000`

## 1. Stack audited

- Mobile: React Native 0.88, Hermes/New Architecture, React Navigation, TanStack Query,
  Zustand, Supabase JS, Keychain, MapLibre Native, Amazon Location Services.
- Backend: Express 5 on Node, Supabase JS, PostgreSQL RPCs/RLS, durable notification worker.
- Admin: Vite 7, React, React Router, Recharts, Supabase JS, Express API.
- Data and authorization: organization-scoped rows, authenticated mobile API middleware,
  service-role admin API, PostgreSQL functions and RLS.

The audit covered startup/navigation, auth/session restoration, home, ride search and
creation, request/booking flows, profiles, maps/autocomplete, active rides/realtime,
notifications, admin tables/health, API middleware, query patterns, migrations, and build
configuration.

## 2. Baseline measurements

### Checks run before changes

| Check                                          | Result                                                          |
| ---------------------------------------------- | --------------------------------------------------------------- |
| `npm test -- --runInBand`                      | 10 suites, 83 tests passed, 5.309 s                             |
| `npm --prefix api test`                        | 43 tests passed, 1.368 s                                        |
| `npm run typecheck`                            | Passed                                                          |
| `npm --prefix frontend run build`              | Passed; 2,320.71 kB JS, 668.20 kB gzip for the main admin chunk |
| `npm run lint`                                 | No errors; 186 existing warnings                                |
| `npm --prefix frontend run typecheck` / `lint` | Scripts do not exist                                            |

The API was started with the repository's configured local environment. Ten sequential requests
per endpoint were measured with Node `fetch`, including response-body consumption:

| Endpoint            | Statuses |                     p50 |         p95 | Notes                                        |
| ------------------- | -------- | ----------------------: | ----------: | -------------------------------------------- |
| `/health`           | 10 × 200 | 2.78 ms warm sample set |    87.62 ms | First request included connection/setup work |
| `/api/health/ready` | 10 × 200 |               175.98 ms | 1,130.95 ms | Database readiness check dominates           |

Authenticated mobile journeys, real-device frame/memory data, production request distributions,
and PostgreSQL execution plans were not available in this environment. No baseline values are
invented for cold start, time to interactive, login, home, ride search, booking, frame drops,
memory, or authenticated p50/p95/p99.

## 3. Root causes and evidence

### High: repeated mobile auth and startup request work

Before the change, each mobile API request performed token validation, profile lookup, role
lookup, and organization lookup serially. `/api/mobile/me` then looked up the profile and
organization again, while the client separately called `/api/mobile/access` before showing the
pilot. `AuthProvider` could also issue the same `/me` load from initial session restoration and
the initial auth-state event.

Fixes:

- Narrowed the regular middleware profile projection to required auth fields.
- Parallelized role and organization membership checks.
- Returned pilot access from `/api/mobile/me` and used it as the initial validated query value.
- Reused the full own-profile row already loaded for `/me`.
- Deduplicated concurrent `/me` loads per user and coalesced concurrent client session reads.
- Preserved fail-closed pilot behavior and existing account/organization checks.

### High: recommendation and ride-list request waterfalls

`recommendRides` previously waited for organization/config, verification, search, public profiles,
reliability signals, and the learning model in several sequential stages. Driver ride items
waited for accepted requests, pickup points, driver profiles, and rider profiles serially.
Requested rides also waited for pickup points before loading driver profiles. These are independent
queries once their IDs are known.

Fixes:

- Overlapped organization/config with verification.
- Overlapped public profiles, reliability signals, and the cached learning model after search.
- Overlapped accepted-request and pickup queries, then driver and rider profile queries.
- Overlapped requested-ride pickup and profile queries.
- Filtered incoming driver requests at the database relationship instead of downloading unrelated
  requests and filtering them in Node.
- Moved implicit match feedback off the critical booking response path. The authoritative booking
  RPC still completes before success is returned.

### High: admin organization page downloaded whole tables for counts

`GET /api/organizations` downloaded all organizations, profiles, roles, rides, and requests, then
computed counts in Node. The admin page also passed pagination parameters that this endpoint did
not use for that aggregation.

Fix:

- Added a service-role-only PostgreSQL aggregation function that returns organization summaries.
- Added a compatibility fallback for deployments that have not applied the migration yet.
- Added indexes matching organization/status/departure, driver/departure, rider/status/created,
  and unread-notification access patterns.

The migration is present but was not applied to a production or hosted database.

### Medium: admin initial JavaScript bundle included noncritical pages and charts

The baseline build produced a 2,320.71 kB main JS chunk (668.20 kB gzip). After route-level lazy
loading, the initial entry chunk is 432.31 kB (126.76 kB gzip); the console and health modules are
loaded on demand at 1,478.11 kB/428.66 kB gzip and 404.59 kB/111.36 kB gzip respectively. The
MapLibre worker remains a separate 516.71 kB asset.

This is a build-size result, not a claim that every authenticated admin route has the same load
time. The console module is still large and is a remaining split opportunity.

### Medium: location autocomplete requested on every keystroke

The mobile autocomplete handler invoked the maps provider for every text change. It already
discarded stale responses, but obsolete network calls still ran.

Fix: added a 250 ms debounce, sequence invalidation, timer cleanup, and selection/reset cleanup.
The maps provider interface does not currently accept an abort signal, so in-flight provider calls
cannot be cancelled without a broader interface change.

### Medium: home data was not query-cached

Home launched independent upcoming, notification, announcement, impact, and achievement requests.
Announcements, impact, and achievements were held in local component state, so returning to the
screen could repeat unchanged work.

Fix: moved the three noncritical home queries to TanStack Query with explicit 2–5 minute freshness
policies. Upcoming and notifications keep their existing freshness/authoritative behavior.

### Low: health polling continued while the browser page was hidden

The system-health page polled every 45 seconds regardless of document visibility.

Fix: hidden pages skip polling and refresh when visibility returns; timers and listeners are
cleaned up.

## 4. Files changed

- `api/index.js` — request IDs, slow-request structured logs, organization stats RPC path.
- `api/mobile.js` — narrower auth projections, concurrent middleware and ride queries, `/me`
  pilot result, server-side request filtering, nonblocking match feedback.
- `src/lib/auth-provider.tsx` — `/me` pilot state and concurrent-load deduplication.
- `src/lib/api.ts` — concurrent session-read coalescing and mobile correlation IDs.
- `src/hooks/use-pilot.ts` — reuse server-validated `/me` pilot result.
- `src/hooks/use-home.ts` — cached home announcements/impact/achievements.
- `src/features/home/HomeOverview.tsx` — use cached home data.
- `src/hooks/use-location-autocomplete.ts` — debounce and obsolete-search cleanup.
- `src/navigation/RootNavigator.tsx` — lazy-load protected navigation screens.
- `frontend/src/App.tsx` — lazy-load admin console and health route modules.
- `frontend/src/lib/api.ts` — admin correlation IDs.
- `frontend/src/pages/console.tsx` — abort obsolete list/detail requests.
- `frontend/src/pages/system-health.tsx` — pause hidden-page polling.
- `supabase/migrations/20261026000002_performance_indexes_and_org_stats.sql` — justified indexes
  and the service-role organization aggregation function.

## 5. Verification after changes

| Check                                                   | Result                                          |
| ------------------------------------------------------- | ----------------------------------------------- |
| `npm test -- --runInBand`                               | 10 suites, 83 tests passed                      |
| `npm --prefix api test`                                 | 43 tests passed                                 |
| `npm run typecheck`                                     | Passed                                          |
| `npm --prefix frontend run build`                       | Passed; lazy chunks listed above                |
| `npm run android:build`                                 | Passed; debug APK build successful in 46 s      |
| `node --check api/index.js; node --check api/mobile.js` | Passed                                          |
| `git diff --check`                                      | Passed; only line-ending normalization warnings |
| `npm run lint`                                          | Passed with 185 existing warnings and no errors |
| `npm run format:check`                                  | Existing check remains failing in 31 files      |

After restarting the API, ten-request checks also showed correlation IDs on every response:

| Endpoint            | Statuses |       p50 |       p95 |
| ------------------- | -------- | --------: | --------: |
| `/health`           | 10 × 200 |   3.50 ms |  91.80 ms |
| `/api/health/ready` | 10 × 200 | 109.92 ms | 496.75 ms |

The health comparison is not a controlled performance claim: the sample is small and the readiness
path depends on an external database. It does verify that the observability change is active and
that the endpoint remained healthy.

## 6. Safety and consistency

- Booking, cancellation, and seat reservation remain PostgreSQL RPCs with their existing row-lock
  and trigger rules; no availability is treated as authoritative from a client cache.
- Organization IDs continue to come from the authenticated profile/RLS path. The new aggregation
  function is callable only by `service_role`, and the API still scopes moderator requests.
- The mobile API caches no privileged response in a shared cache. Home freshness applies only to
  non-authoritative announcements, impact summaries, and achievements.
- The own profile is still returned only through the authenticated `/me` route. Regular middleware
  requests no longer fetch unused profile columns.
- Realtime and active-ride lifecycle code was not disabled or weakened.
- Correlation logs include request ID, method, path, status, and duration; they do not include
  tokens, passwords, request bodies, or precise location data.

## 7. Remaining bottlenecks and next steps

1. Apply `20261026000002_performance_indexes_and_org_stats.sql` only through the existing reviewed
   migration process, then run `EXPLAIN (ANALYZE, BUFFERS)` for tenant-scoped ride search,
   upcoming rides, driver requests, and the organization summary against a realistic dataset.
2. Capture 30+ authenticated samples for `/api/mobile/me`, recommendations, driving items,
   requested rides, booking, and admin overview; compare p50/p95/p99 with the same account/data.
3. Profile a debug and release Android build on a representative device/emulator for cold/warm
   start, time to interactive, frame drops, memory, and list scrolling. No device profiler was
   available in this run.
4. Split `frontend/src/pages/console.tsx` into route modules if admin route startup remains slow
   after the initial lazy-load change.
5. Add virtualized mobile list screens and incremental loading after measuring realistic ride
   history sizes. The current screens still use scroll containers and should be profiled before
   changing their layout.
6. Enable a local Supabase/PostgreSQL container or provide approved staging diagnostics for query
   plans and connection-pool/lock measurements. `npx supabase status` could not inspect Docker
   because Docker Desktop's Linux engine was unavailable.

## 8. Follow-up instrumentation and measured changes

Follow-up revision: working tree after `f2ea6ac` (2026-10-26). The changes are intentionally
incremental and keep Supabase/PostgreSQL, RLS, service-role boundaries, realtime ride streams, and
authoritative lifecycle RPCs intact.

### Instrumentation added

Set `PERF_LOGGING=true` for the API and mobile `PERF_LOGGING=true` / admin
`VITE_PERF_LOGGING=true` when profiling. Logs are structured and local-only:

- Mobile startup/navigation and screen-ready markers.
- React Profiler commit duration and base duration for instrumented screens.
- Mobile/admin API session-read, network, parse, status, and total timing with correlation IDs.
- API request duration and Supabase gateway/DB request duration (URL paths only; no tokens,
  bodies, or location payloads).
- MapLibre initialization, ready, unmount, and error timing.
- Realtime subscription status, subscribe latency, event type, and live-location freshness.

This separates client/session, network, API-server, Supabase request, render, map, and realtime
stages. PostgreSQL execution time is still not directly observable from the repository runtime;
the Supabase request duration includes gateway/database work and must be paired with hosted logs or
`EXPLAIN (ANALYZE, BUFFERS)` on an approved staging dataset.

### Focused changes

- Removed the first-render `fontsLoaded` null gate; the app uses system fonts and can hide the
  splash after its first committed render.
- Avoided a duplicate active-ride invalidation when the initial snapshot completed after the
  realtime channel connected, while retaining reconnect/app-resume refresh behavior.
- Reduced mobile list/live/impact payload projections and server-filtered upcoming rider rides.
- Scoped organization analytics and green-impact organization lookups at the database query,
  instead of downloading unrelated tenants for Node-side filtering.
- Parallelized admin summary invitations with count queries and skipped the workspace lookup for
  organization moderators who cannot switch workspaces.
- Coalesced concurrent admin session reads.
- Coalesced repeated readiness checks for five seconds and reused an in-flight readiness probe.

### Same-scenario before/after measurement

Command for both samples: start the API on `127.0.0.1:4000`, then run
`npm run perf:api` (or set `PERF_PATHS=/api/health/ready PERF_SAMPLES=10`). The script issues
sequential requests and consumes each response body.

| Revision / condition | Statuses | p50 | p95 |
| --- | --- | ---: | ---: |
| Before, no readiness cache | 9 × 200, 1 × 503 | 1,136.76 ms | 2,008.40 ms |
| After, 5-second in-process cache | 10 × 200 | 2.38 ms | 382.01 ms |

The after sample's first request was the slowest (382.01 ms) and the remaining requests hit the
cache. The comparison proves the repeated-probe improvement under this local workload; it does not
prove a hosted database or physical-device improvement. Authenticated journeys, Supabase Query
Performance/Performance Advisor/Index Advisor output, realtime service metrics, and device frame
data still require an approved staging project and a representative device.

### Verification after follow-up changes

- `npm test -- --runInBand`: 10 suites, 83 tests passed.
- `npm --prefix api test`: 43 tests passed.
- `npm run typecheck`: passed.
- `npm --prefix frontend run build`: passed; initial admin JS 432.79 kB / 126.91 kB gzip; console
  chunk 1,478.11 kB / 428.66 kB gzip; MapLibre worker 516.71 kB.
- `node --check api/index.js; node --check api/mobile.js; node --check api/performance.js`: passed.
- `npm run lint`: passed with existing warnings and no errors.

No new database migration was added or applied by the follow-up work. The reviewed
`20261026000002_performance_indexes_and_org_stats.sql` remains pending the existing migration
approval/deployment process and must be validated with real query plans before production use.
