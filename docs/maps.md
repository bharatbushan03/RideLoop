# Maps and location selection

GreenCommute uses Amazon Location Service for maps, search, geocoding, and routing. MapLibre Native
renders AWS map styles in the mobile app, and MapLibre GL JS renders the admin web map. The mock
provider is available for local mobile development.

## Architecture

```text
components/location     LocationAutocomplete, MapPreview, SelectedLocationCard
hooks                   useLocationAutocomplete, useRouteEstimate
services/maps           aws-provider, mock-provider, factory
utils/route.ts          A to B distance
utils/location.ts       Coordinate validation
types/location.ts       SelectedLocation, RouteEstimate
```

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `AWS_LOCATION_API_KEY` | Yes | Amazon Location API key used to load map styles and tiles. |
| `AWS_LOCATION_REGION` | Yes | AWS Region for map requests, such as `us-east-1`. |
| `AWS_MAP_STYLE_ID` | Optional | AWS map style. Defaults to `Standard`. |
| `MAPS_USE_MOCK` | Optional | Set `true` to force the mock provider in local development. |
| `APP_ENV` | Optional | When `production`, the mock provider is disabled. |

The mobile and admin web builds use different environment files:

- Mobile: configure the variables above in the repository root `.env`.
- Admin web: configure `VITE_AWS_LOCATION_REGION`, `VITE_AWS_MAP_STYLE_ID`, and
  `VITE_AWS_LOCATION_API_KEY` in `frontend/.env`.

The API key must allow the operations the app uses. For maps, allow `geo:GetMap*` and
`geo-maps:GetTile` for the selected region/provider. For the mobile search and routing flows, also
allow the Places and Routes resources used by the same key. A key that can read only the style
descriptor will still fail when MapLibre requests vector tiles.

## Providers

| Provider | When active | Production |
| --- | --- | --- |
| Amazon Location Service | Default | Yes |
| Mock | `MAPS_USE_MOCK=true` | No |

AWS Location handles autocomplete, geocoding, reverse geocoding, route distance, and map tiles.
Route distance falls back to a straight-line estimate when routing is unavailable.

The active ride screen uses MapLibre for the authorized live map and an
approximate route line between the current location and the next stop. The
existing Amazon Location integration exposes route summaries, not turn-by-turn
maneuver instructions, so drivers can hand off the next stop to the installed
Google Maps/navigation app. The UI labels this handoff explicitly; a line on
the GreenCommute map is not presented as turn-by-turn guidance.

## Components

### `LocationAutocomplete`

Search, select a suggestion, resolve it, then return a `SelectedLocation` with validated
coordinates.

### `SelectedLocationCard`

Shows the selected label, coordinates, endpoint, and clear action.

### `MapLocationPicker`

Uses the AWS Standard map style for interactive location selection. Riders can tap the map or use
their current location.

### `MapPreview`

Shows the AWS map, start and destination markers, route line, and distance estimate.

## Local development

Configure `AWS_LOCATION_API_KEY` and `AWS_LOCATION_REGION` in `.env`. Use
`AWS_MAP_STYLE_ID=Standard` for the default road map style.

For the admin dashboard, configure the corresponding `VITE_AWS_*` values in `frontend/.env` and
restart the Vite dev server after changing them.

For offline development, set:

```env
MAPS_USE_MOCK=true
```

Restart Metro after changing `.env`.
