# RideLoop upgrade implementation notes

## Database migration order

Apply the existing migrations in filename order, then:

1. `20261024000000_mobility_domain_foundations.sql`
2. `20261024000001_rewards_lifecycle_and_completion.sql`

Use the normal Supabase workflow from the repository root:

```bash
npx supabase db reset       # local development only; includes seed data
npx supabase db push        # linked hosted project
```

These migrations are additive. They keep the current shared Supabase project,
`organization_id` scoping, API service-role boundary, and existing RLS. They do
not create a separate database per organization.

## Matching baseline

`api/matching.js` implements `deterministic-explainable-v1`:

- hard filters run before scoring: organization, active status, seats, future
  departure, configured direction, vehicle category, driver account, and the
  configured verification rule;
- the score combines pickup proximity, destination proximity, departure fit,
  route direction, free/priced preference, reliability confidence, and identity
  verification;
- organization matching weights are normalized from `config.matching_weights`;
- every returned result includes the score, component breakdown, model version,
  reasons, and an endpoint-deviation proxy. The proxy is explicitly not a
  driving-route detour when an external route provider is unavailable;
- match outcomes are written to `matching_outcomes` on a best-effort basis and
  never override hard eligibility or consent.

This is not an ML model. A future model can implement the same output contract
and version identifier after representative, consent-appropriate evaluation
data exists.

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

The default factor set is a configurable RideLoop baseline. It is not direct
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
