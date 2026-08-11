-- Ratings after completed rides

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  rater_id uuid not null references public.profiles (id) on delete cascade,
  ratee_id uuid not null references public.profiles (id) on delete cascade,
  score integer not null,
  comment text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint ratings_score_range check (score between 1 and 5),
  constraint ratings_no_self_rating check (rater_id <> ratee_id),
  constraint ratings_comment_length check (comment is null or char_length(comment) <= 1000)
);

comment on table public.ratings is
  'Peer ratings created only after a ride is completed. Aggregates update on profiles.';

-- One rating per rater per ride
create unique index ratings_unique_rater_per_ride
  on public.ratings (ride_id, rater_id);

create index ratings_ride_id_idx on public.ratings (ride_id);
create index ratings_rater_id_idx on public.ratings (rater_id);
create index ratings_ratee_id_idx on public.ratings (ratee_id);

-- Ensure ride is completed and parties participated
create or replace function public.validate_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ride_row public.rides%rowtype;
  rater_was_accepted_rider boolean;
  ratee_ok boolean;
begin
  select * into ride_row from public.rides where id = new.ride_id;

  if ride_row.id is null then
    raise exception 'Ride not found for rating' using errcode = 'foreign_key_violation';
  end if;

  if ride_row.status is distinct from 'completed' then
    raise exception 'Ratings are only allowed after a ride is completed'
      using errcode = 'check_violation';
  end if;

  if new.rater_id = new.ratee_id then
    raise exception 'Users cannot rate themselves' using errcode = 'check_violation';
  end if;

  select exists (
    select 1
    from public.ride_requests rr
    where rr.ride_id = new.ride_id
      and rr.rider_id = new.rater_id
      and rr.status = 'accepted'
  ) into rater_was_accepted_rider;

  if new.rater_id <> ride_row.driver_id and not rater_was_accepted_rider then
    raise exception 'Only the driver or an accepted rider can rate this ride'
      using errcode = 'check_violation';
  end if;

  -- ratee must be the other party on the ride
  if new.rater_id = ride_row.driver_id then
    select exists (
      select 1
      from public.ride_requests rr
      where rr.ride_id = new.ride_id
        and rr.rider_id = new.ratee_id
        and rr.status = 'accepted'
    ) into ratee_ok;
  else
    ratee_ok := (new.ratee_id = ride_row.driver_id);
  end if;

  if not ratee_ok then
    raise exception 'ratee_id must be a participant on the opposite side of the ride'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger ratings_validate
  before insert on public.ratings
  for each row
  execute function public.validate_rating();

-- Maintain rating_avg / rating_count on the ratee profile
create or replace function public.refresh_profile_rating_aggregates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_id uuid;
begin
  target_id := coalesce(new.ratee_id, old.ratee_id);

  update public.profiles p
  set
    rating_count = agg.cnt,
    rating_avg = case when agg.cnt = 0 then 0 else round(agg.avg_score::numeric, 2) end,
    updated_at = timezone('utc', now())
  from (
    select
      count(*)::integer as cnt,
      coalesce(avg(score), 0)::numeric as avg_score
    from public.ratings
    where ratee_id = target_id
  ) as agg
  where p.id = target_id;

  return coalesce(new, old);
end;
$$;

create trigger ratings_refresh_aggregates
  after insert or delete on public.ratings
  for each row
  execute function public.refresh_profile_rating_aggregates();
