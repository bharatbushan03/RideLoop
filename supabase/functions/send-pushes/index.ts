// send-pushes edge function
//
// Drains public.push_queue and delivers each message via the Expo Push API
// (https://docs.expo.dev/push-notifications/sending-notifications/).
// This is the ONLY component that speaks to a push vendor — swapping Expo
// for Firebase Cloud Messaging later means rewriting this file, nothing else.
//
// Invoke it on a schedule (pg_cron) or via a timer:
//   curl -X POST "<project-ref>.functions.supabase.co/send-pushes" \
//        -H "Authorization: Bearer <anon-key>"
//
// Env (set automatically by Supabase for edge functions):
//   SUPABASE_URL                e.g. https://xyz.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY   service-role key (bypasses RLS on push_queue)
//
// Privacy: queue rows carry only a generic title/body and {type, rideId} in
// data — never routes, names, or contact details.

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_ATTEMPTS = 10;
const BATCH_LIMIT = 25;

type QueueRow = {
  id: string;
  token: string;
  platform: 'ios' | 'android';
  title: string;
  body: string;
  data: Record<string, unknown>;
  attempts: number;
  status: 'queued' | 'sending' | 'sent' | 'delivered' | 'failed';
};

type ExpoTicket = {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
};

function expoPayload(row: QueueRow) {
  return {
    to: row.token,
    title: row.title,
    body: row.body,
    data: row.data,
    sound: 'default',
    ...(row.platform === 'android' ? { channelId: 'default' } : {}),
  };
}

async function claimRow(client: SupabaseClient, id: string): Promise<boolean> {
  // Atomically claim by setting status=sending. A concurrent invocation
  // re-evaluates the WHERE clause after this commit and gets zero rows.
  const { data, error } = await client
    .from('push_queue')
    .update({ status: 'sending' })
    .eq('id', id)
    .eq('status', 'queued')
    .is('sent_at', null)
    .select('id')
    .maybeSingle();

  if (error) {
    console.error(`claim failed for ${id}:`, error.message);
    return false;
  }
  return Boolean(data);
}

async function markFailed(client: SupabaseClient, row: QueueRow, message: string): Promise<void> {
  const nextAttempts = row.attempts + 1;
  await client
    .from('push_queue')
    .update({
      attempts: nextAttempts,
      last_error: message,
      status: nextAttempts >= MAX_ATTEMPTS ? 'failed' : 'queued',
      sent_at: null,
    })
    .eq('id', row.id);
}

async function markSent(client: SupabaseClient, row: QueueRow): Promise<void> {
  await client
    .from('push_queue')
    .update({ status: 'sent', sent_at: new Date().toISOString() })
    .eq('id', row.id);
}

async function recordAttempt(
  client: SupabaseClient,
  row: QueueRow,
  status: 'sent' | 'failed',
  errorMessage?: string,
): Promise<void> {
  await client.from('notification_delivery_attempts').upsert(
    {
      push_queue_id: row.id,
      provider: 'expo',
      attempt_number: row.attempts + 1,
      status,
      error_message: errorMessage ?? null,
    },
    { onConflict: 'push_queue_id,attempt_number' },
  );
}

async function revokeToken(client: SupabaseClient, token: string): Promise<void> {
  await client
    .from('push_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('token', token);
}

async function sendOne(
  client: SupabaseClient,
  row: QueueRow,
): Promise<'sent' | 'skipped' | 'failed'> {
  // Claim atomically so overlapping invocations cannot double-send.
  const claimed = await claimRow(client, row.id);
  if (!claimed) {
    return 'skipped';
  }

  let response: Response;
  try {
    response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(expoPayload(row)),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'network error';
    await markFailed(client, row, message);
    await recordAttempt(client, row, 'failed', message);
    return 'failed';
  }

  const body = (await response.json()) as { data?: ExpoTicket[] };
  const ticket = body.data?.[0];

  if (response.ok && ticket?.status === 'ok') {
    await markSent(client, row);
    await recordAttempt(client, row, 'sent');
    return 'sent';
  }

  const details = ticket?.details?.error ?? ticket?.message ?? `HTTP ${response.status}`;
  if (details === 'DeviceNotRegistered') {
    // Token is dead — stop queueing to it entirely.
    await revokeToken(client, row.token);
    await markFailed(client, row, details);
    await recordAttempt(client, row, 'failed', details);
    return 'failed';
  }
  await markFailed(client, row, details);
  await recordAttempt(client, row, 'failed', details);
  return 'failed';
}

Deno.serve(async () => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY', { status: 500 });
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: rows, error } = await client
    .from('push_queue')
    .select('*')
    .is('sent_at', null)
    .eq('status', 'queued')
    .lt('attempts', MAX_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(BATCH_LIMIT);

  if (error) {
    console.error('failed to fetch queue:', error.message);
    return new Response(error.message, { status: 500 });
  }

  let sent = 0;
  let failed = 0;
  for (const row of rows as QueueRow[]) {
    const outcome = await sendOne(client, row);
    if (outcome === 'sent') sent += 1;
    if (outcome === 'failed') failed += 1;
  }

  return new Response(JSON.stringify({ sent, failed }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
