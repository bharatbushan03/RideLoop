# GreenCommute upgrade gap analysis and implementation plan

Date: 2026-10-24

## Verified repository state

GreenCommute is an existing three-app system:

- `src/` — React Native 0.88 / TypeScript mobile app using React Navigation, TanStack Query, Zustand, React Native Keychain, MapLibre, and Supabase-backed sessions.
- `api/` — Express API. Mobile ride/profile/lifecycle requests use an authenticated bearer token; admin endpoints use the API service-role client and server-side role checks.
- `frontend/` — Vite/React admin console with platform (`/admin`) and organization (`/org/:orgId`) routes.
- `supabase/` — one Supabase PostgreSQL project with versioned migrations, RLS, RPCs, seed data, push queue, safety tables, verification, analytics events, and API telemetry.

The current deployment is **one shared Supabase project with tenant keys and RLS**, not separate databases or projects per organization. `organizations` is a platform registry in that same database. Organization data is isolated primarily by `organization_id`, authenticated RPCs, API scoping, and RLS. A separate physical database per organization is not implemented and should not be claimed.

## Main gaps against the requested target

1. **Matching** — the candidate RPC now returns tenant identity and endpoint distances for a server-side `hybrid-learning-to-rank-v2` pipeline. Hard eligibility stays outside the score; the API combines route/time/reliability features with a conservative online logistic model trained from matching outcomes and feedback. The mobile result exposes the model version, explanation, feature breakdown, learning confidence, and feedback outcome id. Navigation-provider detour remains a labelled estimate until a route result is available.
2. **Green metrics** — no server-authoritative completed-trip impact records, versioned emissions methodology, net/gross/detour separation, uncertainty, or deduplicated personal/organization/platform impact reporting.
3. **Lifecycle and reliability** — the actual database state model is `active | in_progress | completed | cancelled`; request state is separate. Cancellation RPCs are atomic, but notice-period policy, no-show disputes, review/appeal, and confidence-aware reliability history are missing.
4. **Gamification** — no points ledger, idempotent qualifying events, badges, challenges, rewards, or privacy-aware leaderboards.
5. **Vehicle categories** — vehicle details exist as profile/ride text fields, but there is no configurable organization/jurisdiction category registry or two-wheeler eligibility workflow.
6. **Safety/completion** — emergency contacts, reports, blocks, SOS audit, and trip sharing are present. The pilot deliberately has no emergency dispatch integration. Verified trip completion, trusted-contact consent, contact verification, delivery state, and optional location evidence are incomplete.
7. **Notifications** — in-app notifications, preferences, push tokens, a push queue, and reminder RPC exist. Delivery attempts, explicit queued/sent/delivered/failed state, timezone-aware configurable schedules, and the full requested event catalog are incomplete.
8. **Admin/reporting** — both platform and organization admin surfaces exist, but impact, matching quality, challenges/rewards, vehicle policies, no-show review, and notification health are not first-class pages/API resources.
9. **Scalability/security** — API pagination and telemetry exist. Indian phone normalization is now configurable through `DEFAULT_PHONE_COUNTRY_CODE` (the existing pilot remains `+1` unless set to `+91`), organization timezone/language/units are now represented in mobility configuration, and bounded background-job/idempotency foundations are being added for new domains.

## Implementation plan adapted to the existing architecture

1. Add backward-compatible database foundations for organization mobility configuration, vehicle categories, lifecycle events, cancellation/no-show records, matching outcomes, impact records, gamification, trusted-contact consent, notification delivery attempts, and append-only audit/idempotency keys.
2. Add pure, testable API domain modules for deterministic matching, green-impact calculations, lifecycle policy decisions, and points eligibility. Keep all hard filters and tenant scope outside any score.
3. Expose authenticated mobile API endpoints for recommendations, impact summaries, trusted-contact/completion state, and rewards; expose aggregate, scoped admin endpoints for organization/platform dashboards.
4. Add mobile read surfaces using the existing navigation and data clients without moving admin controls into normal-user tabs.
5. Add admin console panels for impact, matching quality, challenges/rewards, vehicle policy, notification health, and review queues, scoped through the existing `requireAdmin`/`scopedOrg` controls.
6. Run the current mobile/API/admin checks, add regression tests for hard boundaries, and document migrations, environment variables, methodology, provider/legal limitations, and deployment order.

## Explicit limitations retained until external configuration exists

- Routing uses Amazon Location when configured and a labelled Haversine fallback; no provider is treated as ground truth when unavailable.
- The matching pipeline is explainable and cold-start safe. The learned component is disabled until representative, consent-appropriate feedback labels exist and is capped at 35% of the final score; it cannot bypass safety, tenant, verification, block-list, or consent rules.
- Safe-arrival messages remain conditional on verified completion and configured consent; the existing pilot still has no emergency-service dispatch.
- Physical rewards, payments, continuous location tracking, speeding enforcement, and jurisdiction-specific legal approval remain operational/legal dependencies.
