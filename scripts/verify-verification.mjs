/**
 * Local smoke test for identity verification RPCs and authorization.
 * Run: node scripts/verify-verification.mjs
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const DRIVER_EMAIL = 'driver@rideloop.local';
const RIDER_EMAIL = 'rider@rideloop.local';
const PASSWORD = 'password123';

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function signIn(email) {
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) {
    throw error;
  }

  return client;
}

async function main() {
  console.log('RideLoop identity verification verification\n');

  const rider = await signIn(RIDER_EMAIL);
  const driver = await signIn(DRIVER_EMAIL);

  const { data: riderStatus, error: riderStatusError } = await rider.rpc(
    'get_own_verification_status',
  );
  assert(!riderStatusError, `get_own_verification_status failed: ${riderStatusError?.message}`);
  const riderRow = Array.isArray(riderStatus) ? riderStatus[0] : null;
  assert(
    riderRow?.status === 'pending',
    `Expected rider pending, got ${riderRow?.status ?? 'none'}`,
  );
  assert(
    riderRow?.is_government_id_verified === false,
    'Pending must not be government-ID verified',
  );
  console.log('✓ Rider has pending verification (not gov-ID verified)');

  const { data: pending, error: pendingError } = await driver.rpc(
    'admin_list_pending_verifications',
  );
  assert(!pendingError, `admin_list_pending_verifications failed: ${pendingError?.message}`);
  assert((pending ?? []).length >= 1, 'Admin should see at least one pending verification');
  const target = pending.find((row) => row.email === RIDER_EMAIL) ?? pending[0];
  console.log(`✓ Admin sees ${pending.length} pending verification(s)`);

  const riderId = (await rider.auth.getUser()).data.user.id;
  await rider.from('profiles').update({ verification_status: 'verified' }).eq('id', riderId);

  const { data: blockedStatus } = await rider.rpc('get_own_verification_status');
  const blockedRow = Array.isArray(blockedStatus) ? blockedStatus[0] : null;
  assert(blockedRow?.status === 'pending', 'Self-update must not change verification_status');
  console.log('✓ Users cannot self-update verification_status');

  const { data: reviewed, error: reviewError } = await driver.rpc('admin_review_verification', {
    p_verification_id: target.verification_id,
    p_decision: 'verified',
    p_review_notes: 'verify-verification.mjs smoke test',
  });
  assert(!reviewError, `admin_review_verification failed: ${reviewError?.message}`);
  assert(reviewed?.status === 'verified', 'Review should return verified row');
  console.log('✓ Admin approved verification');

  const { data: riderAfter, error: riderAfterError } = await rider.rpc(
    'get_own_verification_status',
  );
  assert(!riderAfterError, riderAfterError?.message);
  const afterRow = Array.isArray(riderAfter) ? riderAfter[0] : null;
  assert(afterRow?.status === 'verified', `Expected verified, got ${afterRow?.status}`);
  assert(
    afterRow?.is_government_id_verified === true,
    'Verified row should set is_government_id_verified',
  );
  console.log('✓ Rider status is verified after admin review');

  const { data: pubRow, error: pubError } = await rider
    .from('public_profiles')
    .select('identity_verified')
    .eq('id', riderId)
    .single();
  assert(!pubError, pubError?.message);
  assert(pubRow?.identity_verified === true, 'public_profiles.identity_verified should be true');
  console.log('✓ public_profiles exposes identity_verified boolean only');

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const sessionId = reviewed.provider_session_id;
  const { data: callbackRow, error: callbackError } = await admin.rpc(
    'handle_verification_provider_callback',
    {
      p_provider: 'manual',
      p_provider_session_id: sessionId,
      p_decision: 'expired',
      p_provider_result_ref: 'smoke-test-callback',
    },
  );
  assert(!callbackError, `Provider callback failed: ${callbackError?.message}`);
  assert(callbackRow?.status === 'expired', 'Callback should expire verification');
  console.log('✓ Service role provider callback works');

  console.log('\nAll identity verification checks passed.');
}

main().catch((error) => {
  console.error('\nVerification smoke test failed:', error.message ?? error);
  process.exit(1);
});
