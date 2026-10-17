# RideLoop Admin

Reads the same Supabase project as the mobile app, through the API in `../api`.

```bash
cp ../api/.env.example ../api/.env   # SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
cp .env.example .env                 # VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm --prefix ../api install && npm --prefix ../api start
npm install && npm run dev
```

Sign in with an email that has a `user_roles` row of `admin` or `moderator`.
Production: deploy `api/` (`npm start`) and set `VITE_API_URL` to that origin.
