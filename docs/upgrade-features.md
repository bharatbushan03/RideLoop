# GreenCommute upgrade implementation notes

## Database migration order

Apply the existing migrations in filename order, then:

1. `20261024000000_mobility_domain_foundations.sql`
2. `20261024000001_rewards_lifecycle_and_completion.sql`
3. `20261025000001_ml_matching_pipeline.sql`

Use the normal Supabase workflow from the repository root:

```bash
npx supabase db reset       # local development only; includes seed data
npx supabase db push        # linked hosted project
```

These migrations are additive. They keep the current shared Supabase project,
`organization_id` scoping, API service-role boundary, and existing RLS. They do
not create a separate database per organization.

## Matching pipeline

`api/matching.js` implements `hybrid-learning-to-rank-v2`:

- candidate generation and hard filters run before any score: organization,
  active status, seats, future departure, configured direction, vehicle
  category, driver account, verification, and block-list rules;
- the explainable feature layer combines pickup proximity, destination
  proximity, departure fit, route bearing compatibility, route efficiency,
  free/priced preference, reliability confidence, identity verification, and
  seat capacity;
- the feature score is blended with an online logistic learning-to-rank model
  trained from consented `matching_feedback` labels joined to
  `matching_outcomes`. The model is conservative: it stays in cold-start mode
  until enough labels exist, then contributes at most 35% of the final score;
- reliability events are aggregated with confidence-weighted Bayesian
  smoothing, so a driver with no history does not receive an artificially bad
  score and a small number of events cannot dominate the ranking;
- every result includes the model version, component breakdown, feature vector,
  learned probability, blend weight, training status, outcome id, human-readable
  reasons, and a labelled endpoint-deviation proxy. The proxy is explicitly not
  a driving-route detour when an external route provider is unavailable;
- a requested ride automatically records a `requested` feedback label when a
  matching outcome exists, and the authenticated mobile API exposes explicit
  feedback for useful/not-useful and downstream lifecycle labels;
- matching outcomes and feedback are best-effort telemetry and never override
  hard eligibility, tenant scope, blocking, or consent.

## Green metrics methodology

`api/impact.js` and `green_impact_records` only count completed rides with at
least one accepted rider. One record is unique per ride, so retries and repeated
aggregation cannot double count it.

- gross avoided emissions: one configurable solo petrol baseline per accepted
  passenger;
- detour emissions: configured/recorded detour distance multiplied by the
  actual vehicle category factor;
- net avoided emissions: `max(0, gross - detour)`;
- vehicle trips avoided: accepted passengers, not every passenger on every
  ride by assumption;
- distance uses a directions result when stored, otherwise a labelled Haversine
  estimate;
- every result stores methodology version, distance source, uncertainty, and
  assumptions.

The default factor set is a configurable GreenCommute baseline. It is not direct
measurement and must be replaced or reviewed by the operating organization
before external sustainability claims.

## Cancellation, no-show, and completion

The existing atomic cancellation RPCs remain the seat/concurrency source of
truth. The new tables append cancellation history, policy version, reliability
events, and no-show disputes. `open_no_show_dispute` accepts participant
evidence; it does not impose an automatic penalty. `record_trip_completion_evidence`
stores participant confirmation or an explicitly labelled location estimate.

## Notifications and safe arrival

The existing preference-gated in-app/push queue remains the notification funnel.
Achievement, safe-arrival-pending, and safe-arrival-confirmed event types are
now represented, with achievement preferences and push idempotency keys. A
definitive safe-arrival message still requires an explicit verified completion
workflow and consented trip share; the current pilot has no emergency-service
dispatch integration.

## Configuration

Set `DEFAULT_PHONE_COUNTRY_CODE=+91` for an Indian deployment that accepts
national-format phone numbers. The existing pilot keeps `+1` by default for
backward compatibility. Organization timezone, locale, currency, units,
direction rules, vehicle allowlist, cancellation policy, and green factors live
in `organization_mobility_config`; the current API still reads the legacy
organization `config` JSON for matching-weight compatibility.

## Remaining operational dependencies

- Supabase migrations must be applied before using impact, achievements,
  no-show, matching-outcome, or completion-evidence endpoints.
- A real Supabase service-role key is required by the API for aggregate impact
  materialization and admin reporting; it must never be shipped to mobile or
  the browser.
- Expo/FCM provider credentials and a scheduled worker/cron are still required
  for provider delivery and retry processing. Queued is not delivered.
- Legal/operational review is still required for vehicle eligibility,
  two-wheeler rules, emissions factors, rewards, location evidence, and any
  jurisdiction-specific penalty or safety workflow.
