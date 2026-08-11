-- Explicit grants for PostgREST roles (safe closed-pilot defaults)

grant usage on schema public to anon, authenticated, service_role;

grant select on public.public_profiles to anon, authenticated, service_role;

grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;

grant select, insert, update, delete on public.rides to authenticated;
grant all on public.rides to service_role;

grant select, insert, update on public.ride_requests to authenticated;
grant all on public.ride_requests to service_role;

grant select, insert on public.ratings to authenticated;
grant all on public.ratings to service_role;

-- Sequences (if any future identity columns) — UUID defaults use gen_random_uuid()
grant execute on function public.is_ride_driver(uuid) to authenticated;
grant execute on function public.is_active_account(uuid) to authenticated;
