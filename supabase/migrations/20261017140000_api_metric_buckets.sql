-- Minute buckets for API traffic observed by the GreenCommute API process.
-- organization_id 00000000-0000-0000-0000-000000000000 means the request
-- could not be tied to a verified user organization.

create table if not exists public.api_metric_buckets (
  bucket_minute timestamptz not null,
  organization_id uuid not null,
  category text not null,
  status_class smallint not null,
  requests integer not null,
  duration_sum_ms bigint not null,
  hist jsonb not null default '[]'::jsonb,
  primary key (bucket_minute, organization_id, category, status_class)
);

alter table public.api_metric_buckets enable row level security;
grant all on public.api_metric_buckets to service_role;

create index if not exists api_metric_buckets_minute_idx
  on public.api_metric_buckets (bucket_minute desc);

create or replace function public.add_api_metrics(p_rows jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    return;
  end if;
  for item in select value from jsonb_array_elements(p_rows)
  loop
    insert into public.api_metric_buckets (
      bucket_minute, organization_id, category, status_class, requests, duration_sum_ms, hist
    ) values (
      (item->>'bucket_minute')::timestamptz,
      (item->>'organization_id')::uuid,
      item->>'category',
      (item->>'status_class')::smallint,
      (item->>'requests')::integer,
      (item->>'duration_sum_ms')::bigint,
      coalesce(item->'hist', '[]'::jsonb)
    )
    on conflict (bucket_minute, organization_id, category, status_class)
    do update set
      requests = public.api_metric_buckets.requests + excluded.requests,
      duration_sum_ms = public.api_metric_buckets.duration_sum_ms + excluded.duration_sum_ms,
      hist = (
        select jsonb_agg(
          coalesce((public.api_metric_buckets.hist ->> (idx - 1))::integer, 0)
          + coalesce((excluded.hist ->> (idx - 1))::integer, 0)
          order by idx
        )
        from generate_series(1, 8) as idx
      );
  end loop;
end;
$$;

revoke all on function public.add_api_metrics(jsonb) from public;
grant execute on function public.add_api_metrics(jsonb) to service_role;
