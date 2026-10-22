alter table public.rides
  drop constraint if exists rides_distance_routing_method_valid;

update public.rides
set distance_routing_method = case distance_routing_method
  when 'osrm' then 'directions'
  when 'osrm_unavailable' then 'haversine'
  else distance_routing_method
end
where distance_routing_method in ('osrm', 'osrm_unavailable');

alter table public.rides
  add constraint rides_distance_routing_method_valid
  check (distance_routing_method in ('haversine', 'directions'));

comment on column public.rides.distance_routing_method is
  'Method used to calculate distance: haversine (straight-line) or directions (driving route)';
