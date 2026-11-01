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

Create the account in the Azure portal, open Authentication, and copy the primary key into `api/.env`.
The client ID on that page is optional. When it is set on the API, Search and Route requests include it.
The phone and admin app request tiles from the API. The API adds the subscription key when it calls Azure Maps.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `AZURE_MAPS_SUBSCRIPTION_KEY` | Yes, in `api/.env` | Primary key for Render, Search, and Route. The phone and admin app do not receive it. |
| `AZURE_MAPS_CLIENT_ID` | No, in `api/.env` | Azure Maps account client ID (`x-ms-client-id`). |
| `AZURE_MAPS_DOMAIN` | No, in `api/.env` | Geography host. Defaults to `atlas.microsoft.com`. |
| `AZURE_MAPS_STYLE` | No, in the root `.env` | `road` (default), `dark`, `night`, `satellite`, or `hybrid`. |
| `MAPS_USE_MOCK` | No | Set `true` to force the mock provider in local development. |
| `APP_ENV` | No | `development` or `production`. Leave `MAPS_USE_MOCK` unset in production. |

The phone, admin site, and API do not share the Maps key:

- Mobile: set `API_URL` and, optionally, `AZURE_MAPS_STYLE` and `MAPS_USE_MOCK` in the repository root `.env`. Babel inlines `API_URL`, so restart Metro after a change and reinstall the app.
- Admin web: set `VITE_API_URL` and, optionally, `VITE_AZURE_MAPS_STYLE` in `frontend/.env`. Leave `VITE_API_URL` empty in local development so Vite proxies map and Supabase traffic to the API.
- API: set `AZURE_MAPS_SUBSCRIPTION_KEY` in `api/.env` or on the Render service. The same key serves tiles, search, routing, and assistant geocoding. Leave it empty to disable live maps.

The subscription key is not compiled into the phone or the admin bundle. Map tile requests are rate-limited on the API because the map renderer cannot attach a user session.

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

Configure `AZURE_MAPS_SUBSCRIPTION_KEY` in `api/.env`. Use `AZURE_MAPS_STYLE=road` in the root `.env` for the default road tiles.

Start the API, then start the admin dashboard. The dashboard reads maps through `VITE_API_URL`.

For offline development, set:

```env
MAPS_USE_MOCK=true
```

Restart Metro after changing `.env`.
