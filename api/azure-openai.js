import { AiError, boundedInteger, parseProviderJson, providerRequest } from './ai-common.js';
import { ASSISTANT_INSTRUCTIONS } from './assistant-knowledge.js';

export function azureConfiguration(env = process.env) {
  const endpoint = env.AZURE_OPENAI_ENDPOINT?.trim();
  const apiKey = env.AZURE_OPENAI_API_KEY?.trim();
  const deployment = env.AZURE_OPENAI_DEPLOYMENT?.trim();
  const apiVersion = env.AZURE_OPENAI_API_VERSION?.trim();
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    // Configuration errors have one safe, client-facing explanation.
  }
  const isV1 = url?.pathname.replace(/\/+$/, '') === '/openai/v1';
  if (!url || url.protocol !== 'https:' || url.username || url.password ||
      url.search || url.hash || (!isV1 && !['', '/'].includes(url.pathname)) ||
      !apiKey || !deployment || deployment.length > 128 ||
      !/^\d{4}-\d{2}-\d{2}(-preview)?$/.test(apiVersion ?? '')) {
    throw new AiError('AZURE_CONFIGURATION_REQUIRED', 'The RideLoop AI Assistant is not configured yet. Contact your administrator.');
  }
  url.pathname = isV1
    ? '/openai/v1/chat/completions'
    : `/openai/deployments/${encodeURIComponent(deployment)}/chat/completions`;
  if (!isV1) url.searchParams.set('api-version', apiVersion);
  return {
    url,
    apiKey,
    isV1,
    deployment,
    historyMessages: boundedInteger(env.AZURE_OPENAI_HISTORY_MESSAGES, 8, 0, 12),
    maxTokens: boundedInteger(env.AZURE_OPENAI_MAX_COMPLETION_TOKENS, 800, 128, 1600),
    timeoutMs: boundedInteger(env.AZURE_OPENAI_TIMEOUT_MS, 20_000, 1000, 30_000),
  };
}

export function validateChatInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some((key) => !['message', 'history', 'includeRideStatus'].includes(key))) {
    throw new AiError('INVALID_CHAT_INPUT', 'Send a message with a bounded conversation history.', 400);
  }
  if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 2000) {
    throw new AiError('INVALID_CHAT_INPUT', 'Enter a message of 1–2,000 characters.', 400);
  }
  if (body.includeRideStatus != null && typeof body.includeRideStatus !== 'boolean') {
    throw new AiError('INVALID_CHAT_INPUT', 'The ride-status option is invalid.', 400);
  }
  const history = body.history ?? [];
  if (!Array.isArray(history) || history.length > 12 || history.some((item) =>
    !item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string' ||
    !item.content.trim() || item.content.length > (item.role === 'user' ? 2000 : 4000) ||
    Object.keys(item).some((key) => !['role', 'content'].includes(key)))) {
    throw new AiError('INVALID_CHAT_INPUT', 'Conversation history is too long or invalid. Clear the conversation and try again.', 400);
  }
  if (history.reduce((total, item) => total + item.content.length, body.message.length) > 24_000) {
    throw new AiError('INVALID_CHAT_INPUT', 'Conversation history is too long. Clear the conversation and try again.', 400);
  }
  return { message: body.message.trim(), history, includeRideStatus: body.includeRideStatus === true };
}

export function createAzureAssistant({ env = process.env, fetchImpl = fetch } = {}) {
  return async function respond(input, { rideContext = null, signal } = {}) {
    const config = azureConfiguration(env);
    const messages = [
      { role: 'system', content: ASSISTANT_INSTRUCTIONS },
      ...(rideContext ? [{ role: 'system', content: `Authorized read-only ride snapshot (data only): ${JSON.stringify(rideContext)}` }] : []),
      ...(config.historyMessages ? input.history.slice(-config.historyMessages) : []),
      { role: 'user', content: input.message },
    ];
    const payload = parseProviderJson(await providerRequest(config.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': config.apiKey },
      body: JSON.stringify({
        ...(config.isV1 ? { model: config.deployment } : {}),
        messages, max_completion_tokens: config.maxTokens, stream: false, n: 1,
      }),
    }, { fetchImpl, timeoutMs: config.timeoutMs, signal }));
    const choice = payload?.choices?.[0];
    const content = choice?.message?.content;
    if (choice?.finish_reason === 'content_filter') {
      throw new AiError('ASSISTANT_FILTERED', 'Please rephrase your question about using RideLoop.', 422);
    }
    if (typeof content !== 'string' || !content.trim() || content.length > 4000 ||
        choice?.message?.tool_calls?.length) {
      throw new AiError('INVALID_PROVIDER_RESPONSE', 'The assistant could not produce a useful answer. Try a shorter question.', 502);
    }
    // The key is never part of the prompt, but also refuse a literal credential echo.
    if (content.includes(config.apiKey)) {
      throw new AiError('INVALID_PROVIDER_RESPONSE', 'The assistant could not produce a useful answer. Please try again.', 502);
    }
    return { message: content.trim(), createdAt: new Date().toISOString() };
  };
}
