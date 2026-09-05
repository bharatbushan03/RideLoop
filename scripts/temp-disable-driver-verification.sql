-- Temporarily disable driver verification requirement
-- Run this in Supabase SQL Editor to allow ride publishing without full verification

UPDATE public.pilot_config
SET value = 'false'::jsonb
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

-- To re-enable later, run:
-- UPDATE public.pilot_config SET value = 'true'::jsonb WHERE key = 'REQUIRE_DRIVER_VERIFICATION';
