-- Add document_url column to driver_verifications for uploaded licence/vehicle/insurance files
alter table public.driver_verifications add column if not exists document_url text;

comment on column public.driver_verifications.document_url is
  'URL to the uploaded document (driving licence, vehicle registration, insurance policy)';

-- Allow authenticated users to update their own document_url
create policy driver_verifications_update_own_document
  on public.driver_verifications
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (true);

grant update on public.driver_verifications to authenticated;

/* User-level RPC: update the document_url for a specific verification type.
   Only the subject user can call this. */
create or replace function public.update_driver_verification_document(
  p_verification_type public.driver_verification_type,
  p_document_url text
)
returns public.driver_verifications
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.driver_verifications%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_document_url is not null and not (position('http' in p_document_url) > 0) then
    raise exception 'Invalid document URL' using errcode = 'check_violation';
  end if;

  update public.driver_verifications
  set document_url = p_document_url,
      updated_at = timezone('utc', now())
  where user_id = auth.uid()
    and verification_type = p_verification_type;

  returning * into row;

  return row;
end;
$$;

comment on function public.update_driver_verification_document(public.driver_verification_type, text) is
  'Allow the subject user to upload a document URL for a driver verification item. '
  'Only accessible to the authenticated subject user via RLS.';

revoke all on function public.update_driver_verification_document(public.driver_verification_type, text) from public;
grant execute on function public.update_driver_verification_document(public.driver_verification_type, text) to authenticated;