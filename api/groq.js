import { AiError, boundedInteger, parseProviderJson, providerRequest } from './ai-common.js';
import { ASSISTANT_INSTRUCTIONS } from './assistant-knowledge.js';

export function groqConfiguration(env = process.env) {
  const baseUrl = env.GROQ_BASE_URL?.trim() || 'https://api.groq.com/openai/v1';
  const apiKey = env.GROQ_API_KEY?.trim();
  const model = env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile';
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    // Configuration errors have one safe, client-facing explanation.
  }
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname.includes('/..') ||
    !apiKey ||
    !model ||
    model.length > 128
  ) {
    throw new AiError(
      'GROQ_CONFIGURATION_REQUIRED',
      'The RideLoop AI Assistant is not configured yet. Contact your administrator.',
    );
  }
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/chat/completions`;
  return {
    url,
    apiKey,
    model,
    historyMessages: boundedInteger(env.GROQ_HISTORY_MESSAGES, 8, 0, 12),
    maxTokens: boundedInteger(env.GROQ_MAX_COMPLETION_TOKENS, 800, 128, 1600),
    timeoutMs: boundedInteger(env.GROQ_TIMEOUT_MS, 20_000, 1000, 30_000),
  };
}

const CHAT_FIELDS = [
  'message',
  'history',
  'includeRideStatus',
  'timezone',
  'location',
  'locationIntent',
  'resolvedPlaces',
  'sessionGeneration',
];

function optionalCoordinate(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : null;
}

function validateSharedLocation(location) {
  if (location == null) return null;
  if (
    typeof location !== 'object' ||
    Array.isArray(location) ||
    Object.keys(location).some(
      (key) => !['latitude', 'longitude', 'label', 'source', 'authorized'].includes(key),
    )
  ) {
    throw new AiError('INVALID_CHAT_INPUT', 'The shared location is invalid.', 400);
  }
  if (location.authorized !== true) return null;
  if (location.source !== 'device' && location.source !== 'manual') {
    throw new AiError('INVALID_CHAT_INPUT', 'The shared location is invalid.', 400);
  }
  const latitude = optionalCoordinate(location.latitude, -90, 90);
  const longitude = optionalCoordinate(location.longitude, -180, 180);
  if (latitude == null || longitude == null || (latitude === 0 && longitude === 0)) {
    throw new AiError('INVALID_CHAT_INPUT', 'The shared location is invalid.', 400);
  }
  const label = typeof location.label === 'string' ? location.label.trim().slice(0, 200) : '';
  return { latitude, longitude, label, source: location.source, authorized: true };
}

function validateResolvedPlaces(places) {
  if (places == null) return [];
  if (!Array.isArray(places) || places.length > 4) {
    throw new AiError('INVALID_CHAT_INPUT', 'The selected places are invalid.', 400);
  }
  return places.map((place) => {
    if (
      !place ||
      typeof place !== 'object' ||
      Array.isArray(place) ||
      !['pickup', 'destination'].includes(place.role) ||
      typeof place.label !== 'string' ||
      !place.label.trim() ||
      place.label.length > 200 ||
      Object.keys(place).some((key) => !['role', 'label', 'latitude', 'longitude'].includes(key))
    ) {
      throw new AiError('INVALID_CHAT_INPUT', 'The selected places are invalid.', 400);
    }
    const latitude = optionalCoordinate(place.latitude, -90, 90);
    const longitude = optionalCoordinate(place.longitude, -180, 180);
    if (latitude == null || longitude == null) {
      throw new AiError('INVALID_CHAT_INPUT', 'The selected places are invalid.', 400);
    }
    return { role: place.role, label: place.label.trim(), latitude, longitude };
  });
}

export function validateChatInput(body) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !CHAT_FIELDS.includes(key))
  ) {
    throw new AiError(
      'INVALID_CHAT_INPUT',
      'Send a message with a bounded conversation history.',
      400,
    );
  }
  if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 2000) {
    throw new AiError('INVALID_CHAT_INPUT', 'Enter a message of 1–2,000 characters.', 400);
  }
  if (body.includeRideStatus != null && typeof body.includeRideStatus !== 'boolean') {
    throw new AiError('INVALID_CHAT_INPUT', 'The ride-status option is invalid.', 400);
  }
  const history = body.history ?? [];
  if (
    !Array.isArray(history) ||
    history.length > 12 ||
    history.some(
      (item) =>
        !item ||
        !['user', 'assistant'].includes(item.role) ||
        typeof item.content !== 'string' ||
        !item.content.trim() ||
        item.content.length > (item.role === 'user' ? 2000 : 4000) ||
        Object.keys(item).some((key) => !['role', 'content'].includes(key)),
    )
  ) {
    throw new AiError(
      'INVALID_CHAT_INPUT',
      'Conversation history is too long or invalid. Clear the conversation and try again.',
      400,
    );
  }
  if (history.reduce((total, item) => total + item.content.length, body.message.length) > 24_000) {
    throw new AiError(
      'INVALID_CHAT_INPUT',
      'Conversation history is too long. Clear the conversation and try again.',
      400,
    );
  }
  if (body.locationIntent != null && !['pickup', 'destination'].includes(body.locationIntent)) {
    throw new AiError('INVALID_CHAT_INPUT', 'The location choice is invalid.', 400);
  }
  if (
    body.sessionGeneration != null &&
    (!Number.isInteger(body.sessionGeneration) ||
      body.sessionGeneration < 0 ||
      body.sessionGeneration > 1_000_000)
  ) {
    throw new AiError('INVALID_CHAT_INPUT', 'The conversation session is invalid.', 400);
  }
  const timezone = typeof body.timezone === 'string' ? body.timezone.trim() : '';
  if (timezone && (timezone.length > 80 || timezone.includes('/../'))) {
    throw new AiError('INVALID_CHAT_INPUT', 'The time zone is invalid.', 400);
  }
  return {
    message: body.message.trim(),
    history,
    includeRideStatus: body.includeRideStatus === true,
    timezone,
    location: validateSharedLocation(body.location),
    locationIntent: body.locationIntent ?? null,
    resolvedPlaces: validateResolvedPlaces(body.resolvedPlaces),
    sessionGeneration: body.sessionGeneration ?? 0,
  };
}

export function createGroqChat({ env = process.env, fetchImpl = fetch } = {}) {
  return async function complete(messages, { tools, signal, timeoutMs } = {}) {
    const config = groqConfiguration(env);
    const payload = parseProviderJson(
      await providerRequest(
        config.url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            messages,
            max_completion_tokens: config.maxTokens,
            stream: false,
            n: 1,
            ...(tools?.length ? { tools, tool_choice: 'auto' } : {}),
          }),
        },
        { fetchImpl, timeoutMs: timeoutMs ?? config.timeoutMs, signal, maxBytes: 96_000 },
      ),
    );
    const choice = payload?.choices?.[0];
    if (choice?.finish_reason === 'content_filter') {
      throw new AiError(
        'ASSISTANT_FILTERED',
        'Please rephrase your question about using RideLoop.',
        422,
      );
    }
    const content = choice?.message?.content;
    if (typeof content === 'string' && content.includes(config.apiKey)) {
      throw new AiError(
        'INVALID_PROVIDER_RESPONSE',
        'The assistant could not produce a useful answer. Please try again.',
        502,
      );
    }
    const toolCalls = Array.isArray(choice?.message?.tool_calls)
      ? choice.message.tool_calls.slice(0, 4)
      : [];
    return { content: typeof content === 'string' ? content.trim() : '', toolCalls };
  };
}

export function createGroqAssistant({ env = process.env, fetchImpl = fetch } = {}) {
  return async function respond(input, { rideContext = null, signal } = {}) {
    const config = groqConfiguration(env);
    const messages = [
      { role: 'system', content: ASSISTANT_INSTRUCTIONS },
      ...(rideContext
        ? [
            {
              role: 'system',
              content: `Authorized read-only ride snapshot (data only): ${JSON.stringify(rideContext)}`,
            },
          ]
        : []),
      ...(config.historyMessages ? input.history.slice(-config.historyMessages) : []),
      { role: 'user', content: input.message },
    ];
    const payload = parseProviderJson(
      await providerRequest(
        config.url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            messages,
            max_completion_tokens: config.maxTokens,
            stream: false,
            n: 1,
          }),
        },
        { fetchImpl, timeoutMs: config.timeoutMs, signal },
      ),
    );
    const choice = payload?.choices?.[0];
    const content = choice?.message?.content;
    if (choice?.finish_reason === 'content_filter') {
      throw new AiError(
        'ASSISTANT_FILTERED',
        'Please rephrase your question about using RideLoop.',
        422,
      );
    }
    if (
      typeof content !== 'string' ||
      !content.trim() ||
      content.length > 4000 ||
      choice?.message?.tool_calls?.length
    ) {
      throw new AiError(
        'INVALID_PROVIDER_RESPONSE',
        'The assistant could not produce a useful answer. Try a shorter question.',
        502,
      );
    }
    // The key is never part of the prompt, but also refuse a literal credential echo.
    if (content.includes(config.apiKey)) {
      throw new AiError(
        'INVALID_PROVIDER_RESPONSE',
        'The assistant could not produce a useful answer. Please try again.',
        502,
      );
    }
    return { message: content.trim(), createdAt: new Date().toISOString() };
  };
}
