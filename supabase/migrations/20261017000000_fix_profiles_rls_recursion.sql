-- profiles_select_own_or_org reads public.rides, and ride policies read
-- public.profiles. Postgres re-enters the profiles policy and raises
-- "infinite recursion detected in policy for relation profiles".
drop policy if exists profiles_select_own_or_org on public.profiles;
