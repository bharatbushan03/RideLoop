/**
 * Local verification for auth helpers and profile completion RPC.
 * Run: node scripts/verify-auth.mjs
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const testEmail = `auth-test-${Date.now()}@rideloop.local`;

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  console.log('RideLoop auth verification\n');

  const { data: otpData, error: otpError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: testEmail,
  });
  assert(!otpError, `generateLink failed: ${otpError?.message}`);
  assert(otpData?.properties?.email_otp, 'Expected email OTP in generateLink response');

  const emailOtp = otpData.properties.email_otp;
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error: verifyError } = await client.auth.verifyOtp({
    email: testEmail,
    token: emailOtp,
    type: 'email',
  });
  assert(!verifyError, `verifyOtp failed: ${verifyError?.message}`);

  const { data: sessionData } = await client.auth.getSession();
  const userId = sessionData.session?.user.id;
  assert(userId, 'Expected authenticated session after OTP verify');

  const { data: completed, error: rpcError } = await client.rpc('complete_pilot_profile', {
    p_full_name: 'Auth Test User',
    p_email: testEmail,
    p_role_hint: 'both',
  });
  assert(!rpcError, `complete_pilot_profile failed: ${rpcError?.message}`);
  assert(completed?.full_name === 'Auth Test User', 'Profile name not saved');
  assert(completed?.account_status === 'active', 'Account should be active after onboarding');

  const { error: badOtpError } = await client.auth.verifyOtp({
    email: testEmail,
    token: '000000',
    type: 'email',
  });
  assert(badOtpError, 'Expected invalid OTP to fail');

  const { error: signOutError } = await client.auth.signOut();
  assert(!signOutError, `signOut failed: ${signOutError?.message}`);

  const { data: afterSignOut } = await client.auth.getSession();
  assert(!afterSignOut.session, 'Expected session cleared after signOut');

  console.log('✓ OTP verify');
  console.log('✓ Profile completion RPC');
  console.log('✓ Invalid OTP rejected');
  console.log('✓ Sign out clears session');
  console.log('\nAll auth verification checks passed.');
}

main().catch((error) => {
  console.error('\nAuth verification failed:', error.message);
  process.exit(1);
});
