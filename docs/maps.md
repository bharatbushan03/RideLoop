# Maps & location selection

RideLoop uses a **provider abstraction** for OpenStreetMap services. UI components never call mapping APIs directly.

## Architecture

```
components/location/     LocationAutocomplete, MapPreview, SelectedLocationCard
hooks/                   useLocationAutocomplete, useRouteEstimate
services/maps/           openstreetmap-provider, mock-provider, factory
utils/route.ts           A → B distance (OSRM routing or haversine fallback)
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

| Variable                    | Required | Description                                                         |
| --------------------------- | -------- | ------------------------------------------------------------------- |
| `EXPO_PUBLIC_MAPS_USE_MOCK` | Optional | Set `true` to force the **mock provider** in non-production builds. |
| `EXPO_PUBLIC_APP_ENV`       | Optional | When `production`, mock provider is **always disabled**.            |

### OpenStreetMap services used

RideLoop uses free and open-source mapping services:

- **Nominatim** - Search, geocoding, and address autocomplete
- **OSRM** (Open Source Routing Machine) - Driving directions and route distance
- **Static map preview** - Via staticmap.openstreetmap.de

**No API keys required!** OpenStreetMap services are public and free to use.

### Usage guidelines

Per Nominatim usage policy:

- Requests include a `User-Agent` header identifying the app
- Reasonable request rates (built-in delays for autocomplete)
- For high-volume production use, consider hosting your own Nominatim instance

## Providers

| Provider          | When active                       | Production                                             |
| ----------------- | --------------------------------- | ------------------------------------------------------ |
| **OpenStreetMap** | Always active (no API key needed) | Yes                                                    |
| **Mock**          | `EXPO_PUBLIC_MAPS_USE_MOCK=true`  | **No** — blocked when `EXPO_PUBLIC_APP_ENV=production` |
| **None**          | Fallback if services unavailable  | Returns empty results / errors                         |

Mock predictions are labeled **"MOCK — development only"**. Mock coordinates use deterministic Bay Area pilot locations.

## Route distance

`mapsService.estimateRouteDistance(start, end)`:

1. Tries **OSRM Route API** (driving, car)
2. Falls back to **haversine** straight-line distance (~label)

Displayed in `MapPreview` for Offer Ride.

## Interactive map selection

`MapLocationPicker` is available from both **Find Ride** and **Offer Ride**. Choose **A** or
**B**, tap the map, and the selected coordinate is reverse-geocoded into the same validated
`SelectedLocation` used by autocomplete. Autocomplete remains available when a precise address is
preferred.

Use **Use my current location** to request device permission, center the map on the phone, and
assign the current position to the active A or B field. Android location permission is requested
only after the user taps that button.

The picker uses Google Maps through `react-native-maps`. Android builds read the Google Maps SDK
key from `GOOGLE_MAPS_API_KEY` or `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` in `.env` when using
`npm run android`. Keep the key out of source control. For a direct Gradle build, pass it explicitly:

```powershell
cd android
./gradlew assembleDebug -PGOOGLE_MAPS_API_KEY=$env:GOOGLE_MAPS_API_KEY
```

The existing OpenStreetMap and OSRM services still provide geocoding and route estimates.

## Components

### `LocationAutocomplete`

Search → select suggestion → resolve → `SelectedLocation` with validated coords.

### `SelectedLocationCard`

Shows label, coordinates, start/destination marker, clear action.

### `MapPreview`

Static map image (OpenStreetMap) or schematic mock preview + route distance.

## Local development

**Default (OpenStreetMap):**

```env
# No configuration needed! OpenStreetMap works out of the box
```

**For testing without internet:**

```env
EXPO_PUBLIC_MAPS_USE_MOCK=true
```

Restart Metro after changing `.env`.

## Migration from Azure Maps

This project was migrated from Azure Maps to OpenStreetMap to:

- Eliminate API key management and costs
- Use free and open-source mapping services
- Support offline-first development with mock provider

The `MapsService` interface remains unchanged, making provider swapping seamless.

## Hosting your own services (optional)

For production deployments with high volume, consider self-hosting:

1. **Nominatim** - Docker image available at `nominatim/nominatim`
2. **OSRM** - Docker image available at `osrm/osrm-backend`
3. Update service URLs in `openstreetmap-provider.ts`

Benefits:

- No rate limits
- Better reliability
- Privacy (no external API calls)
- Customizable search behavior
