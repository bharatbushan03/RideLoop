# GreenCommute matching algorithm

## Goal

Rank rides that are safe, feasible, and useful for a rider without allowing a
statistical score to weaken a hard product rule. The matching service therefore
uses two stages:

1. **Candidate generation** in Supabase: tenant-scoped SQL filters remove
   impossible or unsafe rides.
2. **Hybrid ranking** in the API: a transparent feature score is blended with
   a small, online learning-to-rank component when feedback data is sufficient.

The current model identifier is `hybrid-learning-to-rank-v2` and the learned
component is `online-logistic-v1`.

## Stage 1: hard eligibility

The following are never trade-offs:

- the ride belongs to the authenticated member's organization;
- the ride is active, in the future, and has at least one seat;
- both endpoints are inside the requested radii;
- departure is inside the requested time window;
- the direction and vehicle category are allowed by organization policy;
- the driver account is active and meets the configured verification rule;
- blocked users are excluded by the database function.

The API also applies the tenant check again after the RPC. This defense-in-depth
step is why `organization_id` is part of the current RPC return record. A safe
fallback is used for older deployed RPCs only because those rows are already
tenant-scoped by the authenticated database call.

## Stage 2: feature engineering

All features are normalized to `[0, 1]` and are safe to explain to a user:

| Feature                | Meaning                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| `pickupProximity`      | How close the offered pickup is to the requested start, relative to the selected radius.       |
| `destinationProximity` | How close the offered endpoint is to the requested destination.                                |
| `departureFit`         | Whether departure is inside the requested window, with a smooth edge penalty.                  |
| `routeCompatibility`   | Direction-vector compatibility between the requested and offered corridors.                    |
| `routeEfficiency`      | Endpoint deviation relative to the route's direct distance, not a claimed navigation detour.   |
| `preferenceFit`        | Free/priced preference compatibility.                                                          |
| `reliability`          | Rating plus confidence-weighted reliability events with Bayesian smoothing.                    |
| `verification`         | Identity verification signal.                                                                  |
| `capacity`             | Available-seat signal, intentionally low-weighted so empty capacity cannot outweigh route fit. |

The initial explainable weights are organization-configurable through
`matching_weights`. They are normalized before use, so invalid or all-zero
configuration cannot break the score.

## Learned ranking component

Each recommendation is recorded in `matching_outcomes`. Explicit feedback and
the automatic `requested` lifecycle signal are stored in
`matching_feedback`. The API joins those records and trains a small regularized
logistic model per organization at request time:

- positive targets: `useful`, `requested`, `accepted`, `completed` with increasing
  confidence;
- negative target: `not_useful`;
- fewer than eight usable labels keeps the model in `cold_start` mode;
- L2 regularization and bounded coefficients reduce overfitting;
- the learned probability contributes 0% in cold start and at most 35% after
  training, so sparse feedback cannot cause an abrupt ranking change;
- missing reliability history is treated as uncertainty around neutral, not as
  evidence of bad behavior.

The result carries both the heuristic score and learned probability so operators
can audit whether a ranking change came from route fit or feedback.

## Feedback and privacy

Only route, timing, preference, capacity, verification, rating, and reliability
signals are used. The model does not use a user's name, contact information,
protected traits, or message content. Feedback is organization-scoped and tied
to the authenticated user's own outcome through RLS and API validation.

## Evaluation plan

Before increasing the learned blend beyond the current cap, evaluate on a
time-ordered holdout set with:

- request/accept/completion conversion by top-k;
- not-useful rate and median pickup/destination deviation;
- calibration of predicted acceptance probability;
- cold-start versus trained performance;
- organization and direction slices;
- safety/eligibility invariants and no cross-tenant leakage.

The ranking model is intentionally not a navigation engine. When a directions
provider is unavailable, the UI labels the endpoint-deviation proxy instead of
presenting it as driving-route detour.
