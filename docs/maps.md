# Maps & location selection

RideLoop uses a **provider abstraction** for map services. UI components never call mapping APIs directly.

## Architecture

```text
components/location/     LocationAutocomplete, MapPreview, SelectedLocationCard
hooks/                   useLocationAutocomplete, useRouteEstimate
services/maps/           osm-provider, mock-provider, factory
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

| Variable              | Required | Description                                                          |
| --------------------- | -------- | -------------------------------------------------------------------- |
| `GOOGLE_MAPS_API_KEY` | Android  | Native map canvas key. It is not used for search or routing.        |
| `MAPS_USE_MOCK`       | Optional | Set `true` to force the **mock provider** in non-production builds. |
| `APP_ENV`             | Optional | When `production`, mock provider is **always disabled**.             |

## Providers

| Provider          | When active          | Production |
| ----------------- | -------------------- | ---------- |
| **OpenStreetMap** | Default              | Yes        |
| **Mock**          | `MAPS_USE_MOCK=true` | No         |

Mock predictions are labeled **"MOCK — development only"**. Mock coordinates use deterministic Bay Area pilot locations.

## Route distance

`mapsService.estimateRouteDistance(start, end)`:

1. Uses the OpenStreetMap road router (OSRM) for driving distance and duration.
2. Uses a haversine straight-line estimate when that route is unavailable.

Displayed in `MapPreview` for Offer Ride.

## Interactive map selection

`MapLocationPicker` is available from both **Find Ride** and **Offer Ride**. Choose **A** or
**B**, tap the map, and the selected coordinate is reverse-geocoded into the same validated
`SelectedLocation` used by autocomplete. Autocomplete remains available when a precise address is
preferred.

Use **Use my current location** to request device permission, center the map on the phone, and
assign the current position to the active A or B field. Android location permission is requested
only after the user taps that button.

The picker draws OpenStreetMap tiles. Search and reverse geocoding use OpenStreetMap data through
Photon, and route distance uses OSRM. On Android, `react-native-maps` still needs the Google Maps
native SDK underneath those tiles, so `GOOGLE_MAPS_API_KEY` must be present in every Android build.
That key is not used for search, geocoding, or routing.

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

Search, geocoding, routing, and tiles use OpenStreetMap unless the mock provider is on.

**For testing without internet:**

```env
MAPS_USE_MOCK=true
```

Restart Metro after changing `.env`.

The `MapsService` interface keeps provider-specific API calls out of UI components.
