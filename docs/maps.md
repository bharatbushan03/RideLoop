# Maps & location selection

RideLoop uses a **provider abstraction** for map services. UI components never call mapping APIs directly.

## Architecture

```text
components/location/     LocationAutocomplete, MapPreview, SelectedLocationCard
hooks/                   useLocationAutocomplete, useRouteEstimate
services/maps/           google-provider, mock-provider, factory
utils/route.ts           A → B distance
utils/location.ts        Coordinate validation
types/location.ts        SelectedLocation, RouteEstimate
```

## V1 ride model

Strict **A → B** only:

- Start location (validated)
- Destination (validated)
- No multi-stop routing

## Environment variables

| Variable                | Required | Description                                                         |
| ----------------------- | -------- | ------------------------------------------------------------------- |
| `MAPS_USE_OSM`          | Optional | Set `true` to use OpenStreetMap and Nominatim.                      |
| `GOOGLE_MAPS_API_KEY`   | Optional | Google provider key when OSM is disabled.                           |
| `GOOGLE_PLACES_API_KEY` | Optional | Google Places REST key when OSM is disabled.                        |
| `MAPS_USE_MOCK`         | Optional | Set `true` to force the **mock provider** in non-production builds. |
| `APP_ENV`               | Optional | When `production`, mock provider is **always disabled**.            |

## Providers

| Provider          | When active                                             | Production               |
| ----------------- | ------------------------------------------------------- | ------------------------ |
| **OpenStreetMap** | `MAPS_USE_OSM=true` or Google is not configured         | Yes                      |
| **Google Maps**   | OSM is disabled and `GOOGLE_MAPS_API_KEY` is configured | Yes                      |
| **Mock**          | `MAPS_USE_MOCK=true`                                    | No when production       |
| **None**          | Google Maps is not configured                           | Empty results and errors |

Mock predictions are labeled **"MOCK — development only"**. Mock coordinates use deterministic Bay Area pilot locations.

## Route distance

`mapsService.estimateRouteDistance(start, end)`:

1. Uses Google Maps for search and geocoding.
2. Uses a haversine straight-line estimate when route directions are unavailable.

Displayed in `MapPreview` for Offer Ride.

## Interactive map selection

`MapLocationPicker` is available from both **Find Ride** and **Offer Ride**. Choose **A** or
**B**, tap the map, and the selected coordinate is reverse-geocoded into the same validated
`SelectedLocation` used by autocomplete. Autocomplete remains available when a precise address is
preferred.

Use **Use my current location** to request device permission, center the map on the phone, and
assign the current position to the active A or B field. Android location permission is requested
only after the user taps that button.

The picker uses OpenStreetMap tiles through `react-native-maps`, without a Google Maps SDK key.
Static route previews fall back to the schematic preview because the public OSM tile service does
not provide a static-map endpoint. Google builds read the SDK key from `GOOGLE_MAPS_API_KEY`
when OSM is disabled.

```powershell
cd android
./gradlew assembleDebug -PGOOGLE_MAPS_API_KEY=$env:GOOGLE_MAPS_API_KEY
```

## Components

### `LocationAutocomplete`

Search → select suggestion → resolve → `SelectedLocation` with validated coords.

### `SelectedLocationCard`

Shows label, coordinates, start/destination marker, clear action.

### `MapPreview`

Static map image when supported by the provider, or a schematic preview + route distance.

## Local development

**Default (OpenStreetMap):**

```env
MAPS_USE_OSM=true
```

**For testing without internet:**

```env
MAPS_USE_MOCK=true
```

Restart Metro after changing `.env`.

The `MapsService` interface keeps provider-specific API calls out of UI components.
