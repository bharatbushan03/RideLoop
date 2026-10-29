import { randomUUID } from 'node:crypto';

import { AiError, aiRoute, createAiLimiter } from './ai-common.js';
import { createVoiceTranslatorProvider } from './voice-translator.js';
import { isUuid } from './map.js';

export const TRANSLATOR_LOCKED_MESSAGE = 'Voice Translator unlocks after the driver confirms pickup and your ride begins.';
const SESSION_MS = 10 * 60_000;
const IDLE_MS = 45_000;

export function translatorEligible(access) {
  // Defense in depth on the single-snapshot, authenticated database decision.
  return Boolean(access?.eligible === true && access.ride_status === 'in_progress' &&
    access.request_status === 'accepted' && access.pickup_status === 'picked_up' &&
    access.driver_confirmed === true && access.picked_up_at && access.started_at && !access.completed_at &&
    ['driver', 'rider'].includes(access.participant_role));
}

export async function loadTranslatorAccess(user, rideId, requestId = null) {
  if (!isUuid(rideId) || (requestId != null && !isUuid(requestId))) {
    throw new AiError('INVALID_RIDE', 'The ride or booking identifier is invalid.', 400);
  }
  const { data, error } = await user.client.rpc('ride_translator_access', {
    p_ride_id: rideId, p_request_id: requestId,
  });
  if (error) {
    throw new AiError('PICKUP_VERIFICATION_UNAVAILABLE', 'Pickup eligibility could not be verified. Translation remains locked. Try again or contact your administrator.');
  }
  return (data ?? []).filter((row) => row.ride_id === rideId &&
    row.organization_id === user.profile.organization_id && (!requestId || row.request_id === requestId));
}

export function decodeAudioTurn(body) {
  if (typeof body.audio !== 'string' || body.audio.length > 260_000 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(body.audio)) {
    throw new AiError('INVALID_AUDIO', 'Use a short microphone recording of at most six seconds.', 400);
  }
  const wav = Buffer.from(body.audio, 'base64');
  // Only the app's bounded PCM WAV format is accepted; no URLs or arbitrary files.
  if (wav.length < 3244 || wav.length > 192_044 || wav.toString('ascii', 0, 4) !== 'RIFF' ||
      wav.toString('ascii', 8, 12) !== 'WAVE' || wav.toString('ascii', 12, 16) !== 'fmt ' ||
      wav.readUInt32LE(16) !== 16 || wav.readUInt16LE(20) !== 1 ||
      wav.readUInt16LE(22) !== 1 || wav.readUInt32LE(24) !== 16000 ||
      wav.readUInt32LE(28) !== 32000 || wav.readUInt16LE(32) !== 2 || wav.readUInt16LE(34) !== 16 ||
      wav.toString('ascii', 36, 40) !== 'data' || wav.readUInt32LE(40) !== wav.length - 44 ||
      wav.readUInt32LE(4) !== wav.length - 8 || (wav.length - 44) % 2 !== 0) {
    wav.fill(0);
    throw new AiError('INVALID_AUDIO', 'This recording format is not supported. Please record again.', 400);
  }
  return wav;
}

export function createTranslatorService({
  provider = createVoiceTranslatorProvider(), loadAccess = loadTranslatorAccess,
  publish = async () => { throw new AiError('TRANSLATOR_CONNECTION', 'The live connection is unavailable. Please retry.'); },
  now = Date.now, consume = createAiLimiter(),
} = {}) {
  const sessions = new Map();

  function remove(session) {
    session.controller.abort();
    sessions.delete(session.id);
  }
  function sweep() {
    const time = now();
    for (const session of sessions.values()) {
      if (session.expiresAt <= time || session.lastSeen + IDLE_MS <= time) remove(session);
    }
  }
  const sweepTimer = setInterval(sweep, 15_000);
  sweepTimer.unref?.();

  function member(user) {
    if (!user?.id || !user.profile?.organization_id || user.staffRole !== 'user') {
      throw new AiError('SIGN_IN_REQUIRED', 'Sign in with your organization member account.', 401);
    }
    consume(`translator:control:${user.id}`, 120);
  }
  async function accessFor(user, rideId, requestId) {
    const access = (await loadAccess(user, rideId, requestId)).find((row) => row.request_id === requestId);
    if (!access) throw new AiError('NOT_RIDE_PARTICIPANT', 'This translator is only available to the assigned driver and rider in their organization.', 403);
    if (!translatorEligible(access)) {
      throw new AiError('TRANSLATOR_LOCKED', access.ride_status === 'completed' || access.ride_status === 'cancelled'
        ? 'This ride has ended. Voice translation is no longer available.' : TRANSLATOR_LOCKED_MESSAGE, 409);
    }
    return access;
  }
  async function sessionFor(user, rideId, id) {
    sweep();
    const session = sessions.get(id);
    if (!session || session.userId !== user.id || session.rideId !== rideId ||
        session.organizationId !== user.profile.organization_id) {
      throw new AiError('TRANSLATOR_SESSION_ENDED', 'This translator session has ended. Reopen it from the active ride.', 410);
    }
    try { await accessFor(user, rideId, session.requestId); }
    catch (error) { remove(session); throw error; }
    session.lastSeen = now();
    return session;
  }
  const sessionInfo = (session) => ({
    id: session.id, requestId: session.requestId, role: session.role,
    driverLanguage: session.driverLanguage, riderLanguage: session.riderLanguage,
    topic: session.topic, expiresAt: new Date(session.expiresAt).toISOString(),
  });

  return {
    async status(user, rideId) {
      member(user);
      sweep();
      const rows = await loadAccess(user, rideId);
      return {
        provider: provider.capabilities(),
        participants: rows.map((access) => {
          const room = [...sessions.values()].find((s) => s.rideId === rideId && s.requestId === access.request_id);
          return {
            requestId: access.request_id, role: access.participant_role, eligible: translatorEligible(access),
            message: translatorEligible(access) ? 'Pickup confirmed. You can open the live translator.' : TRANSLATOR_LOCKED_MESSAGE,
            driverLanguage: room?.driverLanguage ?? null, riderLanguage: room?.riderLanguage ?? null,
          };
        }),
      };
    },
    async start(user, rideId, body = {}) {
      member(user);
      if (!isUuid(body.requestId)) throw new AiError('INVALID_REQUEST', 'Choose an accepted rider for this ride.', 400);
      consume(`translator:start:${user.id}`, 6);
      const access = await accessFor(user, rideId, body.requestId);
      provider.assertPair(body.driverLanguage, body.riderLanguage);
      provider.assertPair(body.riderLanguage, body.driverLanguage);
      sweep();
      if (sessions.size >= 500) throw new AiError('TRANSLATOR_BUSY', 'All translator sessions are busy. Try again shortly.', 429);
      const room = [...sessions.values()].find((s) => s.rideId === rideId && s.requestId === body.requestId);
      if (room && (room.driverLanguage !== body.driverLanguage || room.riderLanguage !== body.riderLanguage)) {
        throw new AiError('LANGUAGES_CHANGED', 'The other participant chose different languages. Refresh the translator to join their session.', 409);
      }
      for (const old of sessions.values()) { if (old.userId === user.id) remove(old); }
      const session = {
        id: randomUUID(), userId: user.id, organizationId: user.profile.organization_id,
        rideId, requestId: body.requestId, role: access.participant_role,
        driverLanguage: body.driverLanguage, riderLanguage: body.riderLanguage,
        topic: `ride-translator:${rideId}:${body.requestId}`,
        expiresAt: now() + SESSION_MS, lastSeen: now(), busy: false, controller: new AbortController(),
      };
      sessions.set(session.id, session);
      return sessionInfo(session);
    },
    async heartbeat(user, rideId, id) {
      member(user);
      const session = await sessionFor(user, rideId, id);
      return sessionInfo(session);
    },
    async stop(user, rideId, id) {
      member(user);
      const session = sessions.get(id);
      // Ending one's own bound session remains possible after ride termination.
      if (session && session.userId === user.id && session.rideId === rideId &&
          session.organizationId === user.profile.organization_id) remove(session);
      return { stopped: true };
    },
    async turn(user, rideId, id, body = {}, requestSignal) {
      member(user);
      const session = await sessionFor(user, rideId, id);
      consume(`translator:turn:${user.id}`, 20);
      consume(`translator:turn:org:${user.profile.organization_id}`, 400);
      if (session.busy) throw new AiError('TRANSLATOR_BUSY', 'Wait for your previous phrase to finish.', 429);
      if (Object.keys(body).some((key) => !['text', 'audio', 'withAudio'].includes(key)) ||
          (body.text == null) === (body.audio == null) ||
          (body.withAudio != null && typeof body.withAudio !== 'boolean')) {
        throw new AiError('INVALID_TURN', 'Send one short recording or typed phrase.', 400);
      }
      if (body.text != null && (typeof body.text !== 'string' || !body.text.trim() || body.text.length > 1000)) {
        throw new AiError('INVALID_TURN', 'Enter a phrase of 1–1,000 characters.', 400);
      }
      const audio = body.audio != null ? decodeAudioTurn(body) : null;
      const sourceLanguage = session.role === 'driver' ? session.driverLanguage : session.riderLanguage;
      const targetLanguage = session.role === 'driver' ? session.riderLanguage : session.driverLanguage;
      const timeout = AbortSignal.timeout(30_000);
      const signal = AbortSignal.any([session.controller.signal, timeout, ...(requestSignal ? [requestSignal] : [])]);
      session.busy = true;
      // Recheck while a provider is working. Client realtime is never the security boundary.
      let checking = false;
      const watchdog = setInterval(async () => {
        if (checking) return;
        checking = true;
        try { await accessFor(user, rideId, session.requestId); }
        catch { remove(session); }
        finally { checking = false; }
      }, 2000);
      try {
        const result = await provider.translateTurn({
          audio, text: body.text?.trim(), sourceLanguage, targetLanguage, signal, withAudio: body.withAudio === true,
        });
        await sessionFor(user, rideId, id); // Discard results if the ride ended during translation.
        if (signal.aborted) throw new AiError('TRANSLATOR_SESSION_ENDED', 'Translation stopped. Reopen the translator to try again.', 410);
        const message = {
          id: randomUUID(), requestId: session.requestId, speaker: session.role,
          sourceLanguage, targetLanguage, createdAt: new Date(now()).toISOString(), ...result,
        };
        await publish(session.topic, message);
        return message;
      } finally {
        clearInterval(watchdog);
        audio?.fill(0);
        if (body.audio) body.audio = undefined;
        session.busy = false;
      }
    },
    close() {
      clearInterval(sweepTimer);
      for (const session of sessions.values()) remove(session);
    },
  };
}

export function registerTranslatorRoutes(app, { serviceSupabase, service } = {}) {
  const translator = service ?? createTranslatorService({
    publish: async (topic, payload) => {
      const channel = serviceSupabase.channel(topic, { config: { private: true } });
      try {
        const result = await channel.httpSend('translation', payload, { timeout: 5000 });
        if (!result.success) throw new AiError('TRANSLATOR_CONNECTION', 'The live connection was interrupted. Please reopen the translator.');
      } finally { await serviceSupabase.removeChannel(channel); }
    },
  });
  const path = '/api/mobile/rides/:id/translator';
  app.get(path, aiRoute(async (req, res) => res.json(await translator.status(req.user, req.params.id))));
  app.post(`${path}/sessions`, aiRoute(async (req, res) => res.status(201).json(await translator.start(req.user, req.params.id, req.body))));
  app.post(`${path}/sessions/:sessionId/heartbeat`, aiRoute(async (req, res) => res.json(await translator.heartbeat(req.user, req.params.id, req.params.sessionId))));
  app.delete(`${path}/sessions/:sessionId`, aiRoute(async (req, res) => res.json(await translator.stop(req.user, req.params.id, req.params.sessionId))));
  app.post(`${path}/sessions/:sessionId/turns`, aiRoute(async (req, res) => {
    const controller = new AbortController();
    const disconnected = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', disconnected);
    try { res.json(await translator.turn(req.user, req.params.id, req.params.sessionId, req.body, controller.signal)); }
    finally { res.off('close', disconnected); }
  }));
  return translator;
}
