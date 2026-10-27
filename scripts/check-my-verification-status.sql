-- Run this in Supabase SQL Editor to check your verification status
-- Make sure you're authenticated (run as the logged-in user)

-- 1. Check if driver verification is REQUIRED
SELECT 
  'Driver verification required?' as check_type,
  public.driver_verification_required() as result;

-- 2. Check if driver verification is COMPLETE
SELECT 
  'Driver verification complete?' as check_type,
  public.driver_verification_complete() as result;

-- 3. Check YOUR identity verification status
SELECT 
  'Identity Status' as item,
  p.verification_status as status,
  p.full_name as name,
  p.email
FROM public.profiles p
WHERE p.id = auth.uid();

-- 4. Check YOUR offer-a-ride document items (vehicle/RC, insurance)
SELECT 
  dv.verification_type as item,
  dv.status,
  dv.is_dev_mock as is_test_data,
  dv.verified_at,
  dv.expires_at,
  dv.notes
FROM public.driver_verifications dv
WHERE dv.user_id = auth.uid()
ORDER BY 
  CASE dv.verification_type
    WHEN 'vehicle' THEN 1
    WHEN 'insurance' THEN 2
    ELSE 3 -- legacy records remain visible for data compatibility
  END;

-- 5. Check which items are MISSING or NOT VERIFIED
WITH required_items AS (
  SELECT unnest(ARRAY['vehicle', 'insurance']::text[]) as item_type
),
user_items AS (
  SELECT 
    verification_type::text as item_type,
    status
  FROM public.driver_verifications
  WHERE user_id = auth.uid()
)
SELECT 
  r.item_type as missing_or_incomplete_item,
  COALESCE(u.status, 'not_started') as current_status,
  CASE 
    WHEN u.status = 'verified' THEN '✓ Verified'
    WHEN u.status = 'pending' THEN '⏳ Pending Review'
    WHEN u.status = 'rejected' THEN '❌ Rejected'
    WHEN u.status IS NULL THEN '📝 Not Started'
    ELSE '⚠️ ' || u.status
  END as status_display
FROM required_items r
LEFT JOIN user_items u ON r.item_type = u.item_type
WHERE COALESCE(u.status, 'not_started') != 'verified'
ORDER BY r.item_type;

-- 6. Summary: What's blocking you?
DO $$
DECLARE
  v_required boolean;
  v_complete boolean;
  v_missing_count int;
BEGIN
  SELECT public.driver_verification_required() INTO v_required;
  SELECT public.driver_verification_complete() INTO v_complete;
  SELECT COUNT(*) INTO v_missing_count
  FROM unnest(ARRAY['vehicle', 'insurance']::text[]) as item
  WHERE NOT EXISTS (
    SELECT 1 FROM public.driver_verifications dv
    WHERE dv.user_id = auth.uid()
      AND dv.verification_type::text = item
      AND dv.status = 'verified'
  );
  
  RAISE NOTICE '═══════════════════════════════════════════════════';
  RAISE NOTICE 'VERIFICATION STATUS SUMMARY';
  RAISE NOTICE '═══════════════════════════════════════════════════';
  RAISE NOTICE 'Driver verification REQUIRED: %', v_required;
  RAISE NOTICE 'Driver verification COMPLETE: %', v_complete;
   RAISE NOTICE 'Missing/unverified items: %', v_missing_count;
  RAISE NOTICE '═══════════════════════════════════════════════════';
  
  IF v_required AND NOT v_complete THEN
    RAISE NOTICE '❌ YOU CANNOT PUBLISH RIDES YET';
     IF v_missing_count > 0 THEN
       RAISE NOTICE '   → % vehicle/insurance document items need admin approval', v_missing_count;
    END IF;
  ELSIF v_required AND v_complete THEN
    RAISE NOTICE '✅ YOU CAN PUBLISH RIDES!';
   END IF;
  
  RAISE NOTICE '═══════════════════════════════════════════════════';
END $$;
