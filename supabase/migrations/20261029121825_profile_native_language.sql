-- Native speech language chosen by the member for realtime ride translation.

alter table public.profiles
  add column if not exists native_language text;

alter table public.profiles
  drop constraint if exists profiles_native_language_supported;

alter table public.profiles
  add constraint profiles_native_language_supported
  check (
    native_language is null
    or native_language in (
      'en-IN', 'hi-IN', 'pa-IN', 'bn-IN', 'gu-IN',
      'kn-IN', 'ml-IN', 'mr-IN', 'ta-IN', 'te-IN'
    )
  );

comment on column public.profiles.native_language is
  'Speech language the member speaks, used as their side of realtime ride translation.';
