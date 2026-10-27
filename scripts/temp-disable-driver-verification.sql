-- Legacy compatibility setting only.
-- This does not disable the required vehicle/RC and insurance admin review gate.

UPDATE public.pilot_config
SET value = 'false'::jsonb
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

-- To re-enable later, run:
-- UPDATE public.pilot_config SET value = 'true'::jsonb WHERE key = 'REQUIRE_DRIVER_VERIFICATION';
