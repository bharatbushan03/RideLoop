-- Development script to mark background check as verified for testing
-- Replace 'YOUR_USER_ID' with your actual user ID from Supabase Auth

-- Get your user ID by running: SELECT auth.uid();
-- Or check in Supabase Dashboard > Authentication > Users

DO $$
DECLARE
  v_user_id uuid;
BEGIN
  -- Get the current authenticated user (when running from authenticated session)
  -- OR replace with specific user ID
  v_user_id := auth.uid();
  
  -- If auth.uid() is null (running as service role), replace with specific user:
  -- v_user_id := 'YOUR_USER_ID_HERE'::uuid;
  
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No user ID found. Either authenticate or set v_user_id manually in the script.';
  END IF;
  
  -- Mark background check as verified (dev mock)
  PERFORM public.dev_mark_driver_verification(
    'background_check'::public.driver_verification_type,
    'verified'::public.verification_status
  );
  
  RAISE NOTICE 'Background check marked as verified for user %', v_user_id;
END $$;

-- Verify it worked:
SELECT 
  verification_type,
  status,
  is_dev_mock,
  verified_at
FROM public.driver_verifications
WHERE user_id = auth.uid()
ORDER BY verification_type;

-- Check if driver verification is complete:
SELECT public.driver_verification_complete() as is_complete;
