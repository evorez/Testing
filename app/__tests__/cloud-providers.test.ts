/**
 * The cloud provider layer.
 *
 * The client is the part that has to be right: it talks to a server
 * that is not this phone, over a connection that can fail in a dozen
 * ways, and the person using it is holding a phone rather than sitting
 * at a desk.
 *
 * So the tests here are about the awkward cases: a provider that
 * answers with an error, a provider that answers with something that
 * is not JSON, a key that is refused, a model id that contains a colon
 * (OpenRouter's ":free" suffix has one), and a stream that arrives in
 * pieces rather than all at once.
 */

import {
  CLOUD_PROVIDERS,
  cloudModelEntry,
  cloudModelId,
  isCloudModelId,
  parseCloudModelId,
  providerById,
} from '../src/llama/cloud/providers';
import {
  listModels,
  normaliseBaseUrl,
  streamChat,
  testProvider,
} from '../src/llama/cloud/client';

describe('the provider list', () => {
  it('has OpenRouter and FreeModel in it, with their real addresses', () => {
    const openrouter = providerById('openrouter');
    expect(openrouter?.baseUrl).toBe('https://openrouter.ai/api/v1');

    const freemodel = providerById('freemodel');
    expect(freemodel?.baseUrl).toBe('https://freemodel.in/v1');
    expect(freemodel?.keyHint).toContain('fm_');
  });

  it('only lists providers whose free tier does not need a card', () => {
    // Cerebras wants a payment method, so it is marked as such rather
    // than being dressed up as free.
    const cerebras = providerById('cerebras');
    expect(cerebras?.noCard).toBe(false);

    for (const provider of CLOUD_PROVIDERS) {
      if (provider.id === 'cerebras') continue;
      expect(provider.noCard).toBe(true);
    }
  });

  it('gives every provider a base URL, a key hint and a signup page', () => {
    for (const provider of CLOUD_PROVIDERS) {
      expect(provider.baseUrl).toMatch(/^https:\/\//);
      expect(provider.keyHint.length).toBeGreaterThan(0);
      expect(provider.free.length).toBeGreaterThan(0);
    }
  });
});

describe('the cloud model id', () => {
  it('round-trips a provider and a model', () => {
    const id = cloudModelId('openrouter', 'meta-llama/llama-3.3-70b-instruct');
    expect(isCloudModelId(id)).toBe(true);

    const parsed = parseCloudModelId(id);
    expect(parsed?.providerId).toBe('openrouter');
    expect(parsed?.modelId).toBe('meta-llama/llama-3.3-70b-instruct');
  });

  it('keeps the colons inside a model id', () => {
    // OpenRouter's free models are called "model:free", and some models
    // carry a colon in the middle.
    const parsed = parseCloudModelId(cloudModelId('openrouter', 'x:free'));
    expect(parsed?.modelId).toBe('x:free');

    const both = parseCloudModelId(cloudModelId('groq', 'a:b:c'));
    expect(both?.modelId).toBe('a:b:c');
  });

  it('does not mistake a local model for a cloud one', () => {
    expect(isCloudModelId('gguf-community')).toBe(false);
    expect(parseCloudModelId('gguf-community')).toBeNull();
    expect(parseCloudModelId('cloud:only-a-provider')).toBeNull();
  });

  it('builds a catalogue entry the picker can show', () => {
    const entry = cloudModelEntry('freemodel', 'some-model');
    expect(entry.id).toBe('cloud:freemodel:some-model');
    expect(entry.name).toBe('some-model');
    expect(entry.cloud?.providerId).toBe('freemodel');
  });
});

describe('the base URL', () => {
  it('drops the trailing slashes', () => {
    expect(normaliseBaseUrl('https://api.groq.com/openai/v1/')).toBe(
      'https://api.groq.com/openai/v1',
    );
    expect(normaliseBaseUrl('  https://api.groq.com/openai/v1//  ')).toBe(
      'https://api.groq.com/openai/v1',
    );
  });
});

describe('listing the models a provider offers', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
  });

  it('reads the OpenAI shape', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          data: [
            { id: 'model-a', name: 'Model A' },
            { id: 'model-b', context_length: 32768 },
          ],
        }),
    });

    const models = await listModels('openrouter', 'sk-or-test');
    expect(models.map(m => m.id)).toEqual(['model-a', 'model-b']);
    expect(models[1].contextLength).toBe(32768);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/models');
    expect(init.headers.Authorization).toBe('Bearer sk-or-test');
  });

  it('says what the provider said when the key is refused', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () =>
        JSON.stringify({ error: { message: 'No auth credentials found' } }),
    });

    await expect(listModels('openrouter', 'wrong')).rejects.toThrow(
      /No auth credentials found/,
    );
  });

  it('copes with an error body that is not JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      text: async () => '<html><body>Bad gateway</body></html>',
    });

    await expect(listModels('groq', 'gsk-test')).rejects.toThrow(/Bad gateway/);
  });

  it('refuses to go out without a key', async () => {
    await expect(listModels('groq', '   ')).rejects.toThrow(/No API key/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('testing a provider', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
  });

  it('reports a working key', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ data: [{ id: 'a' }, { id: 'b' }] }),
    });

    const result = await testProvider('freemodel', 'fm_test');
    expect(result.ok).toBe(true);
    expect(result.models).toBe(2);
  });

  it('reports a refused key without repeating the provider jargon', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ error: { message: 'invalid key' } }),
    });

    const result = await testProvider('freemodel', 'nope');
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/refused/i);
  });

  it('reports a wrong address', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 404,
      text: async () => JSON.stringify({ error: { message: 'no route' } }),
    });

    const result = await testProvider('custom', 'key', 'https://wrong.example');
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/base URL/i);
  });

  it('reports a key that wants a paid plan', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 402,
      text: async () => JSON.stringify({ error: { message: 'payment required' } }),
    });

    const result = await testProvider('cerebras', 'csk-test');
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/paid plan/i);
  });
});

describe('streaming a chat turn', () => {
  /**
   * A stand-in for the XHR that React Native cannot replace with
   * fetch — fetch cannot report the body as it arrives, so the client
   * reads the stream off XHR's progress events.
   */
  class FakeXhr {
    static last: FakeXhr | null = null;

    status = 200;
    responseText = '';
    timeout = 0;
    onprogress: ((event: any) => void) | null = null;
    onload: ((event: any) => void) | null = null;
    onerror: ((event: any) => void) | null = null;
    ontimeout: ((event: any) => void) | null = null;
    sentBody: string | null = null;
    url = '';
    headers: Record<string, string> = {};
    listeners: Record<string, (() => void)[]> = {};
    aborted = false;

    constructor() {
      FakeXhr.last = this;
    }

    open(method: string, url: string) {
      this.url = url;
    }

    setRequestHeader(key: string, value: string) {
      this.headers[key] = value;
    }

    addEventListener(name: string, fn: () => void) {
      this.listeners[name] = (this.listeners[name] ?? []).concat(fn);
    }

    send(body: string) {
      this.sentBody = body;
    }

    abort() {
      this.aborted = true;
    }

    /** Push a chunk of the body and report it as progress. */
    push(chunk: string) {
      this.responseText += chunk;
      this.onprogress?.({ target: this });
    }

    /** Finish the response. */
    finish(status = 200) {
      this.status = status;
      this.onload?.({ target: this });
      for (const fn of this.listeners.loadend ?? []) fn();
    }

    fail() {
      this.onerror?.({ target: this });
      for (const fn of this.listeners.loadend ?? []) fn();
    }
  }

  beforeEach(() => {
    (global as any).XMLHttpRequest = FakeXhr;
  });

  it('hands each piece of the answer over as it arrives', async () => {
    const promise = streamChat(
      {
        providerId: 'freemodel',
        apiKey: 'fm_test',
        model: 'a-model',
        messages: [{ role: 'user', content: 'hello' }],
      },
      () => {},
    );

    const xhr = FakeXhr.last!;
    xhr.push('data: {"choices":[{"delta":{"content":"Hel"}}]}\n');
    xhr.push('data: {"choices":[{"delta":{"content":"lo"}}]}\n');
    xhr.push('data: [DONE]\n');
    xhr.finish(200);

    const text = await promise;
    expect(text).toBe('Hello');
    expect(xhr.url).toBe('https://freemodel.in/v1/chat/completions');
    expect(xhr.headers.Authorization).toBe('Bearer fm_test');
    expect(JSON.parse(xhr.sentBody!).stream).toBe(true);
  });

  it('copes with a frame that arrives in the middle of a chunk', async () => {
    const pieces: string[] = [];
    const promise = streamChat(
      {
        providerId: 'groq',
        apiKey: 'gsk_test',
        model: 'm',
        messages: [{ role: 'user', content: 'hi' }],
      },
      piece => pieces.push(piece),
    );

    const xhr = FakeXhr.last!;
    // The frame is cut in half across two progress events.
    xhr.push('data: {"choices":[{"delta":{"content":"wor');
    xhr.push('ld"}}]}\ndata: [DONE]\n');
    xhr.finish(200);

    await promise;
    expect(pieces.join('')).toBe('world');
  });

  it('says what went wrong when the provider refuses the request', async () => {
    const promise = streamChat(
      {
        providerId: 'openrouter',
        apiKey: 'sk-or-bad',
        model: 'm',
        messages: [{ role: 'user', content: 'hi' }],
      },
      () => {},
    );

    const xhr = FakeXhr.last!;
    xhr.responseText = JSON.stringify({ error: { message: 'model not found' } });
    xhr.finish(404);

    await expect(promise).rejects.toThrow(/model not found/);
  });

  it('stops when the turn is aborted', async () => {
    const signal = { aborted: false };
    const promise = streamChat(
      {
        providerId: 'groq',
        apiKey: 'gsk_test',
        model: 'm',
        messages: [{ role: 'user', content: 'hi' }],
        signal,
      },
      () => {},
    );

    const xhr = FakeXhr.last!;
    xhr.push('data: {"choices":[{"delta":{"content":"par"}}]}\n');

    signal.aborted = true;
    await new Promise(resolve => setTimeout(resolve, 300));

    xhr.finish(200);
    await expect(promise).resolves.toEqual(expect.any(String));
    expect(xhr.aborted).toBe(true);
  });
});
