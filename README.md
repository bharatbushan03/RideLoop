# RideLoop

RideLoop is the GREENCOMMUTE closed-pilot carpool app. Members of one organization find a seat, offer a ride, and manage requests from an Android app. A web console covers the same organization for platform admins and organization admins. One Express API and one Supabase project sit behind both clients.

The phone never talks to Postgres with a service-role key. Ride search, booking, cancellation, and notifications go through existing Supabase RPCs and row-level security. The assistant can search and request seats in conversation, and it uses those same RPCs. It does not invent rides, run SQL, or confirm a seat on its own.

## What is in this repository

| Path          | What it is                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/`        | React Native 0.88 Android app. Auth, rides, maps, notifications, and the assistant live here.                                  |
| `android/`    | Android project. There is no `ios/` project. `npm run android` builds and installs a debug app.                                |
| `api/`        | Express API on Node 20+. Mobile routes, admin routes, assistant, translator, and matching.                                     |
| `frontend/`   | Vite admin console. It calls the API and draws Azure Maps tiles with MapLibre. It uses the anon key, not the service-role key. |
| `supabase/`   | SQL migrations, local config, and seed data.                                                                                   |
| `docs/`       | Longer notes on the database, maps, matching, verification, realtime, and the assistant.                                       |
| `render.yaml` | Render blueprint for the API only. The service name is `greencommute-api`, root directory `api`, health check `/api/health`.   |

## How a ride works

1. A driver offers a ride from the Offer tab. The ride is stored with a status of `active`, `in_progress`, `completed`, or `cancelled`.
2. A rider searches from the Find tab, or asks the assistant. Search uses `search_rides`. That function only returns active rides in the signed-in member’s organization, with at least one seat, a future departure window, and a driver who has finished verification.
3. Requesting a seat calls `request_ride`. One request reserves one seat. The database locks the ride row, rejects a duplicate pending or accepted request, and notifies the driver. Request statuses are `pending`, `accepted`, `rejected`, and `cancelled`. There is no separate confirmed status. Pending means the driver has not accepted yet.
4. The rider can cancel their own request while the ride is still active, through `cancel_ride_request`.
5. Price is `price_per_km` or Free. There is no flat fare, and there is no gender field on a ride.

Organization isolation is enforced in the database. A member cannot search or book another organization’s rides by changing a request body.

## Mobile app

Bottom tabs:

- **Home.** Organization snapshot and the assistant launcher. The assistant button is on Home only.
- **Find.** Search by pickup, destination, and time, then request a seat.
- **Offer.** Publish a ride after driver document verification.
- **Rides.** Requests the member made and rides they are driving.
- **Profile.** Account, verification, and safety settings.

Account is a hidden route used by profile flows. It is not a sixth tab.

Other member features:

- Email and phone sign-in, organization join, and pilot allow-list checks.
- Identity and driver-document verification before a member can publish a ride.
- Azure Maps Search, Route, and Render tiles. MapLibre draws those tiles on the phone. The “TomTom” credit is the basemap supplier named by Azure Maps, not a second map SDK. The Azure Maps key stays on the API. Set `MAPS_USE_MOCK=true` to run without it.
- In-app notifications and ride realtime updates.
- Voice translator on an active ride. Speech recognition, translation, and playback stay on the API. The phone only sends audio and plays the result.
- Safety contacts and blocking.

`API_URL` is read from the root `.env` and compiled into the app. Changing it requires a new install. Supabase and Azure Maps credentials stay in `api/.env`. The phone loads that bundled script and does not need the laptop after the USB install finishes.

## Assistant

The chat panel, launcher, history, and Azure deployment are the same assistant the app already had. Ordinary help questions still go to Azure OpenAI with the original system prompt and no tools.

A ride request, such as “Find me a ride to the campus tomorrow morning,” is handled by the API before that plain prompt. The model may call tools. The text the member sees for rides is rendered from tool results, so the model cannot invent a destination, a time, or a seat.

Tools, all running as the signed-in member:

| Tool                     | What it does                                                 |
| ------------------------ | ------------------------------------------------------------ |
| `get_user_context`       | Name, organization, and transport hub. No phone or email.    |
| `get_current_location`   | A location the member explicitly shared on this message.     |
| `geocode_location`       | Turns a typed place into coordinates.                        |
| `search_available_rides` | Calls `search_rides`, then ranks the rows.                   |
| `get_ride_details`       | Refreshes one numbered result from the last search.          |
| `check_ride_eligibility` | Re-checks seats, status, ownership, and an existing request. |
| `create_ride_request`    | Calls `request_ride` only after a later explicit yes.        |
| `get_booking_status`     | The member’s own requests.                                   |
| `cancel_ride_request`    | Calls `cancel_ride_request` only after a later explicit yes. |

Rules that the API enforces:

- Missing pickup, destination, date, or clock time is asked for. “Tomorrow” without a time does not search the whole day. “Tomorrow morning” is 05:00–12:00, afternoon is 12:00–17:00, and evening is 17:00–21:00, in the time zone the phone sends.
- A past window is not silently moved forward.
- Current location is never assumed to be the pickup. The member taps **Use current location** or types a place. Permission denied is not treated as a GPS failure. There is no continuous tracking.
- Search results are numbered. “Book the second” only refers to that list. The model cannot supply a ride id.
- Choosing a ride asks for confirmation. The same message cannot both select and book. “Yes” on a later turn is what calls `request_ride`.
- A successful request is described as pending. The driver still has to accept.
- A duplicate request or a ride that lost its last seat is reported as such. The API does not submit a second request.
- Cancelled, completed, in-progress, full, past, and other-organization rides are dropped before ranking.

Default ranking weights are pickup proximity 30%, destination and route 30%, departure time 20%, seats 10%, and other preferences 10%. An organization can override them in `organization_mobility_config.matching_weights.assistant`. If that is absent, `ASSISTANT_MATCH_WEIGHTS` in `api/.env` is used. Driving-route detour is applied to the top matches only when the API has Azure Maps Route configured. Otherwise the reply says the match is endpoint proximity.

Typed places are geocoded through the API. The API calls Azure Maps only when `AZURE_MAPS_SUBSCRIPTION_KEY` is set in `api/.env`.

Chat history is kept for the current app session. Clearing the chat starts a new server session. Server session state expires after 30 minutes and is stored in the API process, not in a new table.

More detail is in [docs/assistant-agent.md](docs/assistant-agent.md).

## Admin console

`frontend/` is the browser app for operators.

- `/sign-in`, `/login`, `/admin/sign-in`, and `/organization/sign-in` are the login routes. There is no public registration.
- Platform admins have the `admin` role and use `/admin`.
- Organization admins have the `moderator` role and use `/org/:orgId`.
- `/join` accepts an invitation. `/organization/register` is the organization signup path an invitation opens.

Both consoles can review members, invitations, rides, bookings, reports, verifications, announcements, system health, and security. The platform console also has the organization list and the audit page. The organization console does not.

## Security boundaries

- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AZURE_MAPS_SUBSCRIPTION_KEY`, `AZURE_OPENAI_API_KEY`, SMTP credentials, and `MURF_API_KEY` belong in `api/.env` or the host’s environment. They do not belong in the root `.env` or `frontend/.env`.
- The phone and admin app call Supabase and Azure Maps through the API. The API adds the anon key and the Maps key. Clients send the placeholder `rideloop-public`, and the API refuses a service-role credential. Ride tools still use the member’s access token, so `auth.uid()` and row security still apply.
- The assistant cannot query arbitrary tables. Public driver fields come from `public_profiles`, which exposes name, avatar, role, rating, and verification. Phone, email, and vehicle plate are not returned on ride cards.
- `ADMIN_OPEN_ACCESS` skips admin auth. It is for local debugging only. Leave it unset on Render.
- Do not commit `.env` files.

## Prerequisites

- Node.js 20 or newer.
- npm.
- Android Studio, an Android SDK, and a device or emulator, for the phone app.
- A Supabase project. The Supabase CLI is needed only if you apply migrations from this machine.
- Optional: an Azure OpenAI deployment for the assistant, an Azure Maps account (Gen2, SKU G2) for maps and server geocoding, Murf for the voice translator, and SMTP for invitation mail. Azure Maps accounts are available in East US, West US 2, West Central US, North Europe, West Europe, and the global region. They are not available in Central India, so the account region can differ from the resource group.

## Configure

Copy the examples and fill in real values. Do not commit the copies.

```bash
cp .env.example .env
cp api/.env.example api/.env
cp frontend/.env.example frontend/.env
```

On Windows PowerShell, use `Copy-Item .env.example .env` and the same pattern for the other two files.

### Root `.env` (compiled into the phone)

| Variable           | Purpose                                                                                                                                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_URL`          | API origin, with no path. A trailing slash is removed. Local example: `http://localhost:4000`. An Android emulator reaches the computer at `http://10.0.2.2:4000`. The phone uses this for auth, data, maps, and realtime. |
| `AZURE_MAPS_STYLE` | Map style sent to the API. Default `road`. The subscription key stays in `api/.env`.                                                                                                                                       |
| `MAPS_USE_MOCK`    | `true` skips live maps.                                                                                                                                                                                                    |
| `APP_ENV`          | `development` or `production`.                                                                                                                                                                                             |
| `PILOT_NAME`       | Label for the closed pilot.                                                                                                                                                                                                |
| `PERF_LOGGING`     | `true` turns on timing logs.                                                                                                                                                                                               |

### `api/.env` (server only)

| Variable                                                                                               | Purpose                                                                                   |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`                                                                    | Supabase project. The API adds the anon key when the phone or admin app calls through it. |
| `SUPABASE_SERVICE_ROLE_KEY`                                                                            | Admin and worker operations. Never put this in the phone or admin env.                    |
| `PORT`                                                                                                 | Defaults to `4000`.                                                                       |
| `CORS_ORIGIN`                                                                                          | Comma-separated browser origins. Empty allows any origin.                                 |
| `WEB_APP_URL`                                                                                          | Admin site origin used in invitation links.                                               |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`                         | Optional invitation email. Without SMTP, Supabase Auth sends the invite.                  |
| `DEFAULT_PHONE_COUNTRY_CODE`                                                                           | Used when a member types a national phone number.                                         |
| `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_API_VERSION` | Assistant. The voice translator does not use these.                                       |
| `AZURE_MAPS_SUBSCRIPTION_KEY`, `AZURE_MAPS_CLIENT_ID`, `AZURE_MAPS_DOMAIN`                             | Tiles, search, and routing for the phone and admin app, plus assistant geocoding.         |
| `ASSISTANT_MATCH_WEIGHTS`                                                                              | Optional JSON weight override.                                                            |
| `MURF_API_KEY`                                                                                         | Voice translator. Leave empty until it is configured.                                     |
| `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`                                                              | Used only by `npm run bootstrap:superadmin` inside `api/`.                                |
| `ADMIN_OPEN_ACCESS`                                                                                    | Local only.                                                                               |

### `frontend/.env`

`VITE_API_URL` is the API origin. Leave it empty in local development so Vite proxies API, auth, database, storage, and realtime requests to `http://localhost:4000`. In production it must be the same API origin the phone uses, with no trailing slash. `VITE_ADMIN_DEV_OPEN=true` opens the dashboard without a login and is local only. `VITE_AZURE_MAPS_STYLE` chooses the map style. Supabase keys and the Azure Maps subscription key stay in `api/.env`.

## Database

From the repository root, with the Supabase CLI logged in and linked:

```bash
supabase db push
```

For a disposable local database:

```bash
supabase start
supabase db reset
```

`supabase/seed.sql` runs on `db reset` only. It inserts three local accounts, all with password `password123`:

| Email                       | Person      |
| --------------------------- | ----------- |
| `driver@greencommute.local` | Dana Driver |
| `rider@greencommute.local`  | Riley Rider |
| `both@greencommute.local`   | Alex Both   |

Those accounts are not created on a hosted project by `db push`. Do not reuse that password outside local development.

The first platform admin on a hosted project is created with:

```bash
npm --prefix api run bootstrap:superadmin
```

Set `SUPERADMIN_EMAIL` and `SUPERADMIN_PASSWORD` in `api/.env` first. The password must be at least 8 characters. If an `admin` role already exists, the script stops unless you pass `--force`.

Schema notes, verification, and matching are documented in [docs/database.md](docs/database.md), [docs/identity-verification.md](docs/identity-verification.md), [docs/offer-ride-document-verification.md](docs/offer-ride-document-verification.md), and [docs/matching-algorithm.md](docs/matching-algorithm.md).

## Run it locally

Install once:

```bash
npm install
npm --prefix api install
npm --prefix frontend install
```

Start the API:

```bash
npm run dev:api
```

That listens on port 4000 and does not restart when files change. `npm --prefix api run dev` is the watch mode. `GET /api/health` returns `{ status: 'ok' }` without checking the database. `GET /api/health/ready` returns 200 only when Supabase answers.

Two install paths:

- Android Studio’s Run button, **Build > Build APK(s)**, `npm run android:build`, and `npm run android:release` put the JavaScript inside an APK. USB is only for that install. You can unplug the phone. It needs internet, and it calls whatever `API_URL` was in the root `.env` when that APK was built.
- Terminal development uses Metro. Start it, then install the debug client:

```bash
npm start
npm run android
```

`npm run android` starts Metro itself when port 8081 is free. Leave that terminal open. The phone loads JavaScript from the computer, so saving a file can refresh the app without another Gradle build. Unplugging the phone, or closing Metro, stops that session. The APK commands above are the ones that keep working offline from the laptop.

A local API is only required when `API_URL` is `http://localhost:4000` or `http://10.0.2.2:4000`. An emulator reaches the computer at `http://10.0.2.2:4000`. A physical phone needs the computer’s LAN address, and the API must be listening on that interface. Changing `.env` does not affect an app that is already installed. Run the build again.

Release builds:

```bash
npm run android:build
npm run android:release
```

Start the admin console:

```bash
npm --prefix frontend run dev
```

Vite serves it at `http://localhost:5173`. Point `WEB_APP_URL` at that origin if you are sending invitations.

`npm run perf:api` times a few API calls. It is a measurement script, not a product feature.

## Deploy

`render.yaml` deploys only `api/`. Render runs `npm ci` and `node index.js`, and checks `/api/health`. Set the API secrets on the Render service, including `AZURE_MAPS_SUBSCRIPTION_KEY`. The blueprint does not copy `api/.env`.

A git push updates the API only after Render builds that branch. It does not update an already installed phone app. Ride cards, the place box, and the phone’s time zone ship inside the app binary. Rebuild and reinstall the app after changing `API_URL` or assistant UI.

Deploy the admin console separately and set `VITE_API_URL` to the Render origin. Set the API’s `WEB_APP_URL` and `CORS_ORIGIN` to the admin origin.

If the new app talks to an old API, chat fails because the old API rejects the extra assistant fields (`timezone`, `sessionGeneration`, location). If an old app talks to the new API, ride search in chat still works as text, without cards, and times fall back to UTC because the old app does not send a time zone.

## Maps, translator, and realtime

- Maps: [docs/maps.md](docs/maps.md). One Azure Maps account serves Render tiles, Search, and Route. MapLibre Native draws the phone map and MapLibre GL JS draws the admin map. The API uses the same account for assistant geocoding and the optional driving-route detour. The pilot account is `rideloopmaps` (Gen2, SKU G2) in resource group `rideloop-rg`. The group is in Central India. The account is in East US, which is one of the regions Azure Maps allows.
- Voice translator: [docs/voice-translator.md](docs/voice-translator.md). One Murf key on the API covers recognition, translation, and speech.
- Ride realtime: [docs/ride-realtime-deployment.md](docs/ride-realtime-deployment.md).
- Impact analytics: [docs/analytics.md](docs/analytics.md).

## Scripts worth keeping

| Command                                     | Where                                                |
| ------------------------------------------- | ---------------------------------------------------- |
| `npm start`                                 | Metro bundler for `npm run android`                  |
| `npm run android`                           | Install the debug app and load JavaScript from Metro |
| `npm run android:build`                     | Debug APK with JavaScript inside                     |
| `npm run android:release`                   | Release APK                                          |
| `npm run dev:api`                           | API, no file watch                                   |
| `npm --prefix api run dev`                  | API with file watch                                  |
| `npm run lint`                              | ESLint                                               |
| `npm run typecheck`                         | TypeScript                                           |
| `npm --prefix api start`                    | API without watch                                    |
| `npm --prefix api run bootstrap:superadmin` | First platform admin                                 |
| `npm --prefix frontend run dev`             | Admin console                                        |
| `npm --prefix frontend run build`           | Admin production build                               |
