import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url) });

const force = process.argv.slice(2).includes('--force');
const email = process.env.SUPERADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SUPERADMIN_PASSWORD;
const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

function fail(message) {
  throw new Error(message);
}

if (!email) fail('SUPERADMIN_EMAIL is required in api/.env.');
if (!/^\S+@\S+\.\S+$/.test(email)) fail('SUPERADMIN_EMAIL must be a valid email address.');
if (!password || password.length < 8) {
  fail('SUPERADMIN_PASSWORD is required and must be at least 8 characters.');
}
if (!supabaseUrl || !serviceRoleKey) {
  fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in api/.env.');
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

async function findAuthUser() {
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = (data?.users ?? []).find((candidate) => candidate.email?.toLowerCase() === email);
    if (user) return user;
    if (!data?.nextPage || data.nextPage === page) break;
  }
  return null;
}

async function main() {
  const { data: existingAdmins, error: adminError } = await supabase
    .from('user_roles')
    .select('user_id, role')
    .eq('role', 'admin')
    .limit(1);
  if (adminError) throw adminError;
  if ((existingAdmins ?? []).length > 0 && !force) {
    fail(
      'An admin user_roles row already exists. Refusing to bootstrap another superadmin; rerun with --force if this is intentional.',
    );
  }

  let user = await findAuthUser();
  if (!user) {
    const created = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: email.split('@')[0], account_status: 'active' },
    });
    if (created.error || !created.data.user)
      throw created.error || new Error('Could not create auth user.');
    user = created.data.user;
    console.log(`Created auth user ${user.id} for ${email}.`);
  } else {
    const updated = await supabase.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
    });
    if (updated.error) throw updated.error;
    console.log(`Found existing auth user ${user.id} for ${email}.`);
  }

  const { data: currentProfile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) throw profileError;

  const { error: saveProfileError } = await supabase.from('profiles').upsert(
    {
      id: user.id,
      email: currentProfile?.email || user.email || email,
      full_name: currentProfile?.full_name || user.user_metadata?.full_name || email.split('@')[0],
      account_status: 'active',
    },
    { onConflict: 'id' },
  );
  if (saveProfileError) throw saveProfileError;

const { error: roleError } = await supabase
    .from('user_roles')
    .upsert({ user_id: user.id, role: 'admin' }, { onConflict: 'user_id' });
  // Also ensure all users have a 'user' role row
  const { error: userRoleError } = await supabase
    .from('user_roles')
    .upsert({ user_id: user.id, role: 'user' }, { onConflict: 'user_id' });
  if (userRoleError) throw userRoleError;

  console.log(`Ensured active profile and role=admin for ${email}.`);
  console.log('Next steps:');
  console.log('1. Start the API with the configured api/.env.');
  console.log('2. Sign in to the admin site with this email and SUPERADMIN_PASSWORD.');
  console.log('3. Do not share SUPERADMIN_PASSWORD or place it in a client .env file.');
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
