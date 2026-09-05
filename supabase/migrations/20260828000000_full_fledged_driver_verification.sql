-- Full-fledged Driver Verification migration
-- Adds document URLs (front & back), structured JSONB metadata, storage bucket,
-- and RPCs for user submission and admin review.

-- 1. Extend driver_verifications table
alter table public.driver_verifications
  add column if not exists document_url text,
  add column if not exists document_url_back text,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

comment on column public.driver_verifications.document_url is 'URL of primary document image (front of license, RC, insurance policy).';
comment on column public.driver_verifications.document_url_back is 'URL of secondary document image (back of license, optional).';
comment on column public.driver_verifications.metadata is 'Structured metadata for verification (license number, vehicle make/model/year/plate, insurer, etc.).';

-- 2. Create driver-documents storage bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'driver-documents',
  'driver-documents',
  true,
  10485760, -- 10MB limit
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = true,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- Storage policies for driver-documents bucket
drop policy if exists "driver_documents_select_own_or_admin" on storage.objects;
drop policy if exists "driver_documents_insert_own" on storage.objects;
drop policy if exists "driver_documents_update_own" on storage.objects;
drop policy if exists "driver_documents_delete_own" on storage.objects;

create policy "driver_documents_select_own_or_admin"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'driver-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_pilot_admin(auth.uid())
    )
  );

create policy "driver_documents_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'driver-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "driver_documents_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'driver-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "driver_documents_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'driver-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. RPC: submit_driver_verification
create or replace function public.submit_driver_verification(
  p_verification_type public.driver_verification_type,
  p_document_url text default null,
  p_document_url_back text default null,
  p_metadata jsonb default '{}'::jsonb,
  p_notes text default null
)
returns public.driver_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.driver_verifications%rowtype;
  v_acct public.account_status;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select account_status into v_acct from public.profiles where id = auth.uid();
  if v_acct is distinct from 'active' then
    raise exception 'Only active accounts can submit driver verification' using errcode = '42501';
  end if;

  insert into public.driver_verifications (
    user_id,
    verification_type,
    status,
    provider,
    provider_session_id,
    is_dev_mock,
    document_url,
    document_url_back,
    metadata,
    notes,
    verified_at,
    expires_at,
    reviewed_by,
    updated_at
  )
  values (
    auth.uid(),
    p_verification_type,
    'pending'::public.verification_status,
    'manual'::public.verification_provider,
    'submission-' || gen_random_uuid()::text,
    false,
    p_document_url,
    p_document_url_back,
    coalesce(p_metadata, '{}'::jsonb),
    p_notes,
    null,
    null,
    null,
    timezone('utc', now())
  )
  on conflict (user_id, verification_type) do update
  set
    status = 'pending'::public.verification_status,
    provider = 'manual'::public.verification_provider,
    provider_session_id = 'submission-' || gen_random_uuid()::text,
    is_dev_mock = false,
    document_url = coalesce(excluded.document_url, driver_verifications.document_url),
    document_url_back = coalesce(excluded.document_url_back, driver_verifications.document_url_back),
    metadata = coalesce(excluded.metadata, driver_verifications.metadata),
    notes = coalesce(excluded.notes, driver_verifications.notes),
    verified_at = null,
    expires_at = null,
    reviewed_by = null,
    updated_at = timezone('utc', now())
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.submit_driver_verification(public.driver_verification_type, text, text, jsonb, text) is
  'Submits or updates a driver verification item for admin review. Sets status to pending and is_dev_mock to false.';

revoke all on function public.submit_driver_verification(public.driver_verification_type, text, text, jsonb, text) from public;
grant execute on function public.submit_driver_verification(public.driver_verification_type, text, text, jsonb, text) to authenticated;

-- 4. Update get_driver_verification_items to return document URLs and metadata
drop function if exists public.get_driver_verification_items();

create or replace function public.get_driver_verification_items()
returns table (
  verification_type public.driver_verification_type,
  status public.verification_status,
  provider public.verification_provider,
  provider_session_id text,
  is_dev_mock boolean,
  document_url text,
  document_url_back text,
  metadata jsonb,
  notes text,
  verified_at timestamptz,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  return query
  select
    dv.verification_type,
    dv.status,
    dv.provider,
    dv.provider_session_id,
    dv.is_dev_mock,
    dv.document_url,
    dv.document_url_back,
    dv.metadata,
    dv.notes,
    dv.verified_at,
    dv.expires_at
  from public.driver_verifications dv
  where dv.user_id = auth.uid()
  order by dv.verification_type;
end;
$$;

comment on function public.get_driver_verification_items() is
  'Returns the current user driver verification items including document URLs and metadata.';

revoke all on function public.get_driver_verification_items() from public;
grant execute on function public.get_driver_verification_items() to authenticated;

-- 5. Update admin_list_driver_verifications to return document URLs and metadata
drop function if exists public.admin_list_driver_verifications();

create or replace function public.admin_list_driver_verifications()
returns table (
  user_id uuid,
  full_name text,
  email text,
  verification_type public.driver_verification_type,
  status public.verification_status,
  is_dev_mock boolean,
  document_url text,
  document_url_back text,
  metadata jsonb,
  notes text,
  verified_at timestamptz,
  expires_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not public.is_pilot_admin(auth.uid()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  select
    dv.user_id,
    p.full_name,
    p.email,
    dv.verification_type,
    dv.status,
    dv.is_dev_mock,
    dv.document_url,
    dv.document_url_back,
    dv.metadata,
    dv.notes,
    dv.verified_at,
    dv.expires_at,
    dv.updated_at
  from public.driver_verifications dv
  join public.profiles p on p.id = dv.user_id
  order by
    case when dv.status = 'pending' then 0 else 1 end,
    dv.updated_at desc;
end;
$$;

comment on function public.admin_list_driver_verifications() is
  'Admin queue: lists driver verification items with applicant profile, documents, and metadata.';

revoke all on function public.admin_list_driver_verifications() from public;
grant execute on function public.admin_list_driver_verifications() to authenticated;
