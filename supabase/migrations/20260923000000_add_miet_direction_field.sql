-- Add direction field for MIET-centered ride model
-- This migration adds support for TO MIET and FROM MIET ride directions

-- Add ride_direction enum
create type ride_direction as enum ('to_miet', 'from_miet');

-- Add direction column to rides table
alter table public.rides 
add column direction ride_direction not null default 'to_miet';

-- Add constraint to ensure MIET coordinates are correctly used based on direction
-- Note: These are placeholder coordinates - update with actual MIET College coordinates
alter table public.rides 
add constraint rides_miet_direction_valid check (
  (direction = 'to_miet' and 
   end_lat between 32.7273 - 0.01 and 32.7273 + 0.01 and
   end_lng between 74.8570 - 0.01 and 74.8570 + 0.01) or
  (direction = 'from_miet' and 
   start_lat between 32.7273 - 0.01 and 32.7273 + 0.01 and
   start_lng between 74.8570 - 0.01 and 74.8570 + 0.01)
);

-- Add constraint to prevent MIET to MIET rides
alter table public.rides 
add constraint rides_not_miet_to_miet check (
  not (
    start_lat between 32.7273 - 0.01 and 32.7273 + 0.01 and
    start_lng between 74.8570 - 0.01 and 74.8570 + 0.01 and
    end_lat between 32.7273 - 0.01 and 32.7273 + 0.01 and
    end_lng between 74.8570 - 0.01 and 74.8570 + 0.01
  )
);

-- Add comment explaining the direction field
comment on column public.rides.direction is 
  'Ride direction in MIET-centered model: to_miet (user start → MIET) or from_miet (MIET → user destination)';

-- Create index on direction for efficient filtering
create index rides_direction_idx on public.rides (direction);
