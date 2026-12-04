# Ride assistant

The existing RideLoop assistant stays the only chat surface. Ordinary help questions and ride requests use Groq through the API. Set `GROQ_BASE_URL`, `GROQ_API_KEY`, and `GROQ_MODEL` in the API environment; never put the key in the mobile app. The configured model receives the original system prompt and may use server-side ride tools.

## Tools

All tools run in the API process as the signed-in member. The model cannot send SQL, and it cannot choose `user_id`, `organization_id`, or a ride id. Search results are numbered. Later turns can only act on those numbers.

| Tool                     | Responsibility                                               |
| ------------------------ | ------------------------------------------------------------ |
| `get_user_context`       | Name, organization, and transport hub. No phone or email.    |
| `get_current_location`   | A location the member explicitly shared for this message.    |
| `geocode_location`       | Azure Maps geocode for a place the member named.             |
| `search_available_rides` | `search_rides` for the member’s organization, then ranked.   |
| `get_ride_details`       | Refreshes one numbered result.                               |
| `check_ride_eligibility` | Re-checks seats, status, ownership, and an existing request. |
| `create_ride_request`    | Calls `request_ride` only after a later explicit yes.        |
| `get_booking_status`     | The member’s own requests.                                   |
| `cancel_ride_request`    | Calls `cancel_ride_request` only after a later explicit yes. |

Selecting “ride 2” shows the ride and asks for confirmation. The same message cannot both select and book. A pending request is not described as accepted. `request_ride` remains the booking path, including its seat lock, duplicate rejection, and driver notification.

## Ranking

Default weights, normalized if overridden:

- Pickup proximity 30%
- Destination and route compatibility 30%
- Departure time 20%
- Seat availability 10%
- Price, verification, and other preferences 10%

Cancelled, completed, in-progress, full, past, and other-organization rides are removed. When Azure Maps routing is configured, the top matches are re-scored with a driving-route detour. Otherwise the reply says the match uses endpoint proximity.

Override weights with `organization_mobility_config.matching_weights.assistant` or, if that is absent, `ASSISTANT_MATCH_WEIGHTS` in `api/.env`.

## Location and time

“Tomorrow morning” and similar phrases use the time zone sent by the phone. A missing destination, pickup, date, or time is asked for. The current location is not used as the pickup unless the member taps **Use current location** for that search. There is no continuous tracking. If permission is denied, the member types a place. Typed places are geocoded on the phone when the app has Azure Maps configured, and on the server when `AZURE_MAPS_SUBSCRIPTION_KEY` is set in `api/.env`.

## What did not change in the database

No new tables or RLS policies. Search, requests, cancellation, and notifications stay on `search_rides`, `request_ride`, `cancel_ride_request`, and the existing request trigger. RideLoop’s request statuses are `pending`, `accepted`, `rejected`, and `cancelled`. There is no separate confirmed status; accepted means the driver accepted the seat.
