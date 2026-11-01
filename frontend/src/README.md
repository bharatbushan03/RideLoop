# GreenCommute Admin

Reads the same Supabase project as the mobile app, through the API in `../api`.

```bash
cp ../api/.env.example ../api/.env   # API-only: SUPABASE_URL + both Supabase keys + WEB_APP_URL
cp .env.example .env                 # VITE_API_URL only. Supabase and map keys stay in ../api/.env
npm --prefix ../api install && npm --prefix ../api start
npm install && npm run dev
```

Sign in with an email that has a `user_roles` row of `admin` or `moderator`.
The explicit web login routes are `/sign-in`, `/login`, `/admin/sign-in`, and `/organization/sign-in`. Platform admins use the `admin` role; organization admins use the `moderator` role. Login uses email and password through `/api/admin/auth/login`; there is no public admin registration. New organization admins are provisioned by invitation and an operator/platform admin must set their password before login.

Production: deploy `api/` (`npm start`), set `VITE_API_URL` to that origin, and set the mobile `API_URL` to the same reachable API origin. The browser and mobile app must never receive `SUPABASE_SERVICE_ROLE_KEY`.
