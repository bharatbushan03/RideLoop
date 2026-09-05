-- ⚡ ONE-CLICK FIX: Mark ALL driver verification items as verified (DEV/TEST ONLY)
-- Run this in Supabase SQL Editor when logged in as your user
-- This will allow you to publish rides immediately

DO $$
DECLARE
  v_user_id uuid;
  v_item text;
BEGIN
  -- Get current user
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION '❌ Not authenticated. Please log in to Supabase Dashboard first.';
  END IF;
  
  RAISE NOTICE '══════════════════════════════════════════════════════';
  RAISE NOTICE '⚡ AUTO-VERIFYING ALL ITEMS FOR USER: %', v_user_id;
  RAISE NOTICE '══════════════════════════════════════════════════════';
  
  -- Mark each verification item as verified
  FOREACH v_item IN ARRAY ARRAY['driving_license', 'vehicle', 'insurance', 'background_check']
  LOOP
    BEGIN
      PERFORM public.dev_mark_driver_verification(
        v_item::public.driver_verification_type,
        'verified'::public.verification_status
      );
      RAISE NOTICE '✓ Marked % as VERIFIED', v_item;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE '⚠️  Could not verify %: %', v_item, SQLERRM;
    END;
  END LOOP;
  
  -- Also verify identity if not already verified
  IF EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = v_user_id 
      AND verification_status != 'verified'
  ) THEN
    UPDATE public.profiles
    SET verification_status = 'verified'
    WHERE id = v_user_id;
    RAISE NOTICE '✓ Marked IDENTITY as VERIFIED';
  ELSE
    RAISE NOTICE '✓ Identity already verified';
  END IF;
  
  RAISE NOTICE '══════════════════════════════════════════════════════';
  RAISE NOTICE '✅ VERIFICATION COMPLETE!';
  RAISE NOTICE '══════════════════════════════════════════════════════';
END $$;

-- Verify it worked:
SELECT 
  'Final Status' as check_type,
  public.driver_verification_complete() as can_publish_rides;

-- Show all your verification items:
SELECT 
  dv.verification_type as item,
  dv.status,
  dv.is_dev_mock as test_data,
  dv.verified_at
FROM public.driver_verifications dv
WHERE dv.user_id = auth.uid()
ORDER BY dv.verification_type;
