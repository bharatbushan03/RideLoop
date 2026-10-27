-- The offer-a-ride document requirement cannot be disabled.
-- Vehicle/RC and insurance approval is always enforced by the database.

-- Check current setting
SELECT 
  key,
  value,
  'Current setting' as note
FROM public.pilot_config
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

-- This legacy setting is retained for compatibility, but changing it does
-- not bypass the publish trigger.
UPDATE public.pilot_config
SET value = 'false'::jsonb
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

-- Verify it's disabled
SELECT 
  key,
  value,
  CASE 
    WHEN value::text = 'false' THEN '🔒 Legacy flag is false, but document approval remains required'
    WHEN value::text = 'true' THEN '🔒 Document approval REQUIRED - vehicle/RC and insurance'
    ELSE '⚠️ Unknown value'
  END as status
FROM public.pilot_config
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

-- Test if you can publish now
SELECT 
  'Can publish rides?' as check,
  CASE 
    WHEN public.driver_verification_required() THEN
      'NO - admin-approved documents are still required ❌'
    ELSE
      'YES - requirement disabled ✅'
  END as result;

/* 
═══════════════════════════════════════════════════════════
TO RESTORE THE LEGACY CONFIG VALUE:
═══════════════════════════════════════════════════════════

UPDATE public.pilot_config
SET value = 'true'::jsonb
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

═══════════════════════════════════════════════════════════
*/
