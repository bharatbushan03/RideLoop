# Maps & location selection

RideLoop uses a **provider abstraction** for Azure Maps. UI components never call Azure APIs directly.

## Architecture

```
components/location/     LocationAutocomplete, MapPreview, SelectedLocationCard
hooks/                   useLocationAutocomplete, useRouteEstimate
services/maps/           azure-provider, mock-provider, factory
utils/route.ts           A → B distance (Route API or haversine fallback)
utils/location.ts        Coordinate validation
types/location.ts        SelectedLocation, RouteEstimate
```

## V1 ride model

Strict **A → B** only:

- Start location (validated)
- Destination (validated)
- No multi-stop routing

Coordinates are **never** taken from raw user input. Users must pick an autocomplete suggestion (or mock equivalent), which resolves to validated `latitude`, `longitude`, and `label` via `mapsService.resolveLocation()`.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `EXPO_PUBLIC_AZURE_MAPS_KEY` | Production | Azure Maps subscription key (client-side). Create in [Azure Portal](https://portal.azure.com/#create/Microsoft.Maps). |
| `EXPO_PUBLIC_MAPS_USE_MOCK` | Optional | Set `true` to force the **mock provider** in non-production builds. |
| `EXPO_PUBLIC_APP_ENV` | Optional | When `production`, mock provider is **always disabled**. |

### Azure services used

Enable these on your Azure Maps account:

- Search Address Autocomplete
- Search Address (geocoding / place resolution)
- Route Directions (driving distance)
- Render — Static Map (map preview image)

### Key security

- Keys are exposed to the client via `EXPO_PUBLIC_*` — required for mobile REST calls from the app.
- **Restrict the key** in Azure Portal: set allowed origins / referrers where applicable, and scope to Maps APIs only.
- Never commit `.env`. Use separate keys per environment.
- For stricter production setups, proxy Azure calls through a backend later; the `MapsService` interface is designed to swap implementations.

## Providers

| Provider | When active | Production |
|---|---|---|
| **Azure** | Valid `EXPO_PUBLIC_AZURE_MAPS_KEY` and mock not forced | Yes |
| **Mock** | `EXPO_PUBLIC_MAPS_USE_MOCK=true` or dev with no Azure key | **No** — blocked when `EXPO_PUBLIC_APP_ENV=production` |
| **None** | Staging/production without a key | Returns empty results / errors |

Mock predictions are labeled **"MOCK — development only"**. Mock coordinates use deterministic Bay Area pilot locations.

## Route distance

`mapsService.estimateRouteDistance(start, end)`:

1. Tries Azure **Route Directions API** (driving, car)
2. Falls back to **haversine** straight-line distance (~label)

Displayed in `MapPreview` for Offer Ride.

## Components

### `LocationAutocomplete`

Search → select suggestion → resolve → `SelectedLocation` with validated coords.

### `SelectedLocationCard`

Shows label, coordinates, start/destination marker, clear action.

### `MapPreview`

Static map image (Azure) or schematic mock preview + route distance.

## Local development

**Without an Azure key:**

```env
EXPO_PUBLIC_MAPS_USE_MOCK=true
```

**With an Azure Maps key:**

```env
EXPO_PUBLIC_AZURE_MAPS_KEY=your-subscription-key
EXPO_PUBLIC_MAPS_USE_MOCK=false
```

Restart Metro after changing `.env`.
