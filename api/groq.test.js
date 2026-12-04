import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AiError } from './ai-common.js';
import { createGroqAssistant, createGroqChat, groqConfiguration } from './groq.js';

const config = {
  GROQ_BASE_URL: 'https://api.groq.com/openai/v1',
  GROQ_API_KEY: 'test-groq-key',
  GROQ_MODEL: 'llama-test',
};

function response(payload) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Groq configuration', () => {
  it('uses the configured base URL, key, and model', () => {
    const result = groqConfiguration(config);
    assert.equal(result.url.href, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(result.apiKey, 'test-groq-key');
    assert.equal(result.model, 'llama-test');
  });

  it('requires an HTTPS endpoint and a server-side key', () => {
    assert.throws(() => groqConfiguration({ ...config, GROQ_BASE_URL: 'http://localhost/v1' }), {
      code: 'GROQ_CONFIGURATION_REQUIRED',
    });
    assert.throws(() => groqConfiguration({ ...config, GROQ_API_KEY: '' }), {
      code: 'GROQ_CONFIGURATION_REQUIRED',
    });
  });
});

describe('Groq chat clients', () => {
  it('sends assistant tool requests using the configured Groq model', async () => {
    let request;
    const complete = createGroqChat({
      env: config,
      fetchImpl: async (url, init) => {
        request = { url: String(url), init };
        return response({
          choices: [
            {
              finish_reason: 'tool_calls',
              message: {
                content: '',
                tool_calls: [
                  { id: 'tool-1', function: { name: 'search_available_rides', arguments: '{}' } },
                ],
              },
            },
          ],
        });
      },
    });

    const result = await complete([{ role: 'user', content: 'Find a ride' }], {
      tools: [{ type: 'function', function: { name: 'search_available_rides' } }],
    });

    assert.equal(request.url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(request.init.headers.Authorization, 'Bearer test-groq-key');
    const body = JSON.parse(request.init.body);
    assert.equal(body.model, 'llama-test');
    assert.equal(body.tools[0].function.name, 'search_available_rides');
    assert.equal(result.toolCalls[0].function.name, 'search_available_rides');
  });

  it('answers ordinary assistant requests through Groq', async () => {
    const assistant = createGroqAssistant({
      env: config,
      fetchImpl: async (_url, init) => {
        assert.equal(init.headers.Authorization, 'Bearer test-groq-key');
        assert.equal(JSON.parse(init.body).model, 'llama-test');
        return response({ choices: [{ message: { content: 'RideLoop answer' } }] });
      },
    });

    const result = await assistant({ message: 'How do I find a ride?', history: [] });
    assert.equal(result.message, 'RideLoop answer');
  });
});

it('uses a safe error for missing Groq configuration', async () => {
  const assistant = createGroqAssistant({ env: {} });
  await assert.rejects(
    assistant({ message: 'Hello', history: [] }),
    (error) => error instanceof AiError && error.code === 'GROQ_CONFIGURATION_REQUIRED',
  );
});
