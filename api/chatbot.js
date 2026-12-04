import { AiError, aiRoute, createAiLimiter } from './ai-common.js';
import { createRideAgent } from './assistant-agent.js';
import { createGroqAssistant, createGroqChat, validateChatInput } from './groq.js';

/** Uses the existing JWT-scoped Supabase client and explicit user/tenant filters. */
export async function authorizedRideContext(user) {
  const fields = 'id, status, departure_time, started_at, completed_at';
  const [driving, riding] = await Promise.all([
    user.client
      .from('rides')
      .select(fields)
      .eq('driver_id', user.id)
      .eq('organization_id', user.profile.organization_id)
      .order('departure_time', { ascending: false })
      .limit(3),
    user.client
      .from('ride_requests')
      .select(`status, ride:rides!inner(${fields})`)
      .eq('rider_id', user.id)
      .eq('ride.organization_id', user.profile.organization_id)
      .order('created_at', { ascending: false })
      .limit(3),
  ]);
  if (driving.error || riding.error) {
    throw new AiError(
      'RIDE_CONTEXT_UNAVAILABLE',
      'Your ride status could not be verified. Open My Rides or turn off the ride-status option.',
    );
  }
  // Explicit projection also prevents a future select expansion exposing contacts or coordinates.
  const safeRide = (ride) => ({
    reference: ride.id?.slice(0, 8),
    status: ride.status,
    departureTime: ride.departure_time,
    startedAt: ride.started_at,
    completedAt: ride.completed_at,
  });
  return {
    asOf: new Date().toISOString(),
    coverage:
      'Up to three most recent offered rides and three most recent requests; not a complete history.',
    driving: (driving.data ?? []).map(safeRide),
    riding: (riding.data ?? [])
      .filter((row) => row.ride)
      .map((row) => ({
        ...safeRide(row.ride),
        requestStatus: row.status,
      })),
  };
}

export function createAssistantHandler({
  assistant = createGroqAssistant(),
  rideAgent = createRideAgent({ completeChat: createGroqChat() }),
  loadRideContext = authorizedRideContext,
  consume = createAiLimiter(),
} = {}) {
  const busy = new Set();
  return async function handleAssistant(req, res) {
    // Middleware in registerMobileRoutes authenticates membership and pilot access first.
    if (!req.user?.id || !req.user.profile?.organization_id || req.user.staffRole !== 'user') {
      throw new AiError('SIGN_IN_REQUIRED', 'Sign in with your organization member account.', 401);
    }
    const input = validateChatInput(req.body);
    consume(`chat:user:${req.user.id}`, 8);
    consume(`chat:org:${req.user.profile.organization_id}`, 80);
    consume(`chat:day:${req.user.id}`, 200, 86_400_000);
    if (busy.has(req.user.id) || busy.size >= 16) {
      throw new AiError(
        'AI_BUSY',
        'Please wait for the current answer before sending another message.',
        429,
      );
    }
    busy.add(req.user.id);
    const controller = new AbortController();
    const disconnected = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', disconnected);
    try {
      if (rideAgent.shouldHandle(input.message, req.user.id)) {
        const rideReply = await rideAgent.handle(req.user, input, { signal: controller.signal });
        if (!rideReply?.delegate) {
          if (!controller.signal.aborted) res.json(rideReply);
          return;
        }
      }
      const rideContext = input.includeRideStatus ? await loadRideContext(req.user) : null;
      const result = await assistant(input, { rideContext, signal: controller.signal });
      if (!controller.signal.aborted) res.json(result);
    } finally {
      busy.delete(req.user.id);
      res.off('close', disconnected);
    }
  };
}

export function registerChatbotRoutes(app, options = {}) {
  const handleAssistant = createAssistantHandler(options);
  app.post('/api/mobile/assistant/messages', aiRoute(handleAssistant));
}
