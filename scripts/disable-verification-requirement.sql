-- 🔓 DISABLE driver verification requirement completely
-- Run this in Supabase SQL Editor to allow ride publishing without verification
-- This is useful for development and testing

-- Check current setting
SELECT 
  key,
  value,
  'Current setting' as note
FROM public.pilot_config
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

-- Disable the requirement
UPDATE public.pilot_config
SET value = 'false'::jsonb
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

-- Verify it's disabled
SELECT 
  key,
  value,
  CASE 
    WHEN value::text = 'false' THEN '✅ Verification DISABLED - you can publish rides'
    WHEN value::text = 'true' THEN '🔒 Verification REQUIRED - complete all items first'
    ELSE '⚠️ Unknown value'
  END as status
FROM public.pilot_config
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

-- Test if you can publish now
SELECT 
  'Can publish rides?' as check,
  CASE 
    WHEN public.driver_verification_required() THEN 
      'NO - requirement still enabled ❌'
    ELSE 
      'YES - requirement disabled ✅'
  END as result;

/* 
═══════════════════════════════════════════════════════════
TO RE-ENABLE VERIFICATION LATER:
═══════════════════════════════════════════════════════════

UPDATE public.pilot_config
SET value = 'true'::jsonb
WHERE key = 'REQUIRE_DRIVER_VERIFICATION';

═══════════════════════════════════════════════════════════
*/
