-- Add direction field for MIET-centered ride model
-- This migration adds support for TO MIET and FROM MIET ride directions

-- Add ride_direction enum
do $$
begin
  if not exists (select 1 from pg_type where typname = 'ride_direction') then
    create type ride_direction as enum ('to_miet', 'from_miet');
  end if;
end
$$;

-- Add direction column to rides table
alter table public.rides 
add column if not exists direction ride_direction not null default 'to_miet';

-- Do not add coordinate constraints here: legacy rides may predate the
-- MIET-centered model. Direction is validated when new rides are created.

-- Add comment explaining the direction field
comment on column public.rides.direction is 
  'Ride direction in MIET-centered model: to_miet (user start → MIET) or from_miet (MIET → user destination)';

-- Create index on direction for efficient filtering
create index if not exists rides_direction_idx on public.rides (direction);
