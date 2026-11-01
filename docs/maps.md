# Maps and location selection

GreenCommute uses one Azure Maps account for map tiles, place search, geocoding, and driving routes.
MapLibre Native draws the phone map. MapLibre GL JS draws the admin map. Both load Azure Maps
Render raster tiles. Search and Route are called directly from the phone, the admin browser, and
the API. The mock provider is available for local mobile development.

## Architecture

```text
Azure Maps account (pricing tier G2)
  shared key authentication (subscription key)
  optional account client ID sent as x-ms-client-id on Search and Route

  Render 2024-04-01
    raster tiles (microsoft.base.road by default)
    phone: MapLibre Native
    admin: MapLibre GL JS

  Search 1.0
    /search/fuzzy/json            autocomplete and geocode
    /search/address/reverse/json  map tap and current location

  Route 1.0
    /route/directions/json        distance, duration, assistant detour

components/location     LocationAutocomplete, MapPreview, MapLocationPicker
hooks                   useLocationAutocomplete, useRouteEstimate
services/maps           azure-provider, azure-maps, mock-provider, factory
api/assistant-geocode   server Search and Route for the ride assistant
utils/route.ts          straight-line fallback
utils/location.ts       coordinate validation
types/location.ts       SelectedLocation, RouteEstimate
```

The public geography host is `atlas.microsoft.com`. Set `AZURE_MAPS_DOMAIN` only for a regional
or sovereign host such as `us.atlas.microsoft.com`, `eu.atlas.microsoft.com`, `atlas.azure.us`,
or `atlas.azure.cn`. Local authentication on the Maps account must stay enabled, because the
phone, admin site, and API authenticate with the subscription key.

Create the account in the Azure portal, open Authentication, and copy the primary key. The client
ID on that page is optional. When it is set, Search and Route requests include it. Tile requests
authenticate with the subscription key in the tile URL, which is how MapLibre loads Render tiles.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `AZURE_MAPS_SUBSCRIPTION_KEY` | Yes | Primary key for Render, Search, and Route. |
| `AZURE_MAPS_CLIENT_ID` | No | Azure Maps account client ID (`x-ms-client-id`). |
| `AZURE_MAPS_DOMAIN` | No | Geography host. Defaults to `atlas.microsoft.com`. |
| `AZURE_MAPS_STYLE` | No | `road` (default), `dark`, `night`, `satellite`, or `hybrid`. |
| `MAPS_USE_MOCK` | No | Set `true` to force the mock provider in local development. |
| `APP_ENV` | No | `development` or `production`. Leave `MAPS_USE_MOCK` unset in production. |

The mobile app, admin site, and API use different environment files:

- Mobile: set the variables above in the repository root `.env`. Babel inlines them into the app, so restart Metro after a change and reinstall the app.
- Admin web: set `VITE_AZURE_MAPS_SUBSCRIPTION_KEY`, and optionally `VITE_AZURE_MAPS_CLIENT_ID`, `VITE_AZURE_MAPS_DOMAIN`, and `VITE_AZURE_MAPS_STYLE`, in `frontend/.env`. If those are empty, the Vite dev server falls back to the root `.env` values. Restart Vite after changing them.
- API: set `AZURE_MAPS_SUBSCRIPTION_KEY` in `api/.env` or on the Render service. The assistant uses it for geocoding and driving-route detour. Leave it empty to require coordinates from the phone.

The phone and admin keys are visible to those clients. Keep a separate key in `api/.env` when the
server key should not ship in a bundle. Azure Maps primary and secondary keys can be split that way.
Add the admin site origin to the Azure Maps account CORS allowed origins so the browser can call
Search and load tiles.

## Providers

| Provider | When active | Production |
| --- | --- | --- |
| Azure Maps | Default | Yes |
| Mock | `MAPS_USE_MOCK=true` | No |

Azure Maps handles autocomplete, geocoding, reverse geocoding, route distance, and map tiles.
Search is biased toward Jammu, India, and limited to India on the phone and the assistant.
Route distance falls back to a straight-line estimate when routing is unavailable.

The active ride screen uses MapLibre for the authorized live map and an approximate route line
between the current location and the next stop. Azure Maps Route returns a summary, not
turn-by-turn maneuver instructions, so drivers can hand off the next stop to the installed
navigation app. The UI labels this handoff explicitly. A line on the GreenCommute map is not
turn-by-turn guidance.

## Components

### `LocationAutocomplete`

Search, select a suggestion, resolve it, then return a `SelectedLocation` with validated
coordinates.

### `SelectedLocationCard`

Shows the selected label, coordinates, endpoint, and clear action.

### `MapLocationPicker`

Uses the Azure Maps road tiles for interactive location selection. Riders can tap the map or use
their current location.

### `MapPreview`

Shows the Azure map, start and destination markers, route line, and distance estimate.

## Local development

Configure `AZURE_MAPS_SUBSCRIPTION_KEY` in `.env`. Use `AZURE_MAPS_STYLE=road` for the default
road tiles.

For the admin dashboard, configure the corresponding `VITE_AZURE_MAPS_*` values in
`frontend/.env`, or rely on the root `.env` fallback, and restart the Vite dev server.

For offline development, set:

```env
MAPS_USE_MOCK=true
```

Restart Metro after changing `.env`.
