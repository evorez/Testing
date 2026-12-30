/**
 * The OpenAI-compatible client.
 *
 * One client for every provider, because they all speak the same
 * dialect: `GET {base}/models` lists the models, and
 * `POST {base}/chat/completions` answers with a stream of
 * `data: {"choices":[{"delta":{"content":"…"}}]}` frames.
 *
 * The streaming part is not a `fetch`. React Native's fetch is built on
 * XHR and cannot hand back a readable body, so a response arrives all
 * at once and the tokens would appear in one lump. XHR *can* report
 * progress as the body grows, so the stream is read off
 * `xhr.responseText` as it arrives and the frames are cut out of it.
 */

import { providerById, type CloudProvider, type ProviderId } from './providers';

export type CloudModel = {
  /** The exact id the provider wants in the request. */
  id: string;
  /** Something to show a person. */
  name: string;
  /** The context window, when the provider says. */
  contextLength?: number;
  /**
   * Per-token prices in USD when the provider publishes them
   * (OpenRouter does; many others do not). Absent means unknown —
   * never read as free.
   */
  pricing?: { promptPerToken?: number; completionPerToken?: number };
  /**
   * Whether the provider says this model accepts images, when it
   * says. Absent means unknown — image sends are refused until the
   * id itself is recognisably a vision model (see llama/images).
   */
  vision?: boolean;
  /** Explicit provider capabilities; absent means unknown. */
  tools?: boolean;
  reasoning?: boolean;
  alias?: string;
};

export type CloudError = Error & {
  status?: number;
  /** The provider's own explanation, when it sent one. */
  detail?: string;
};

function cloudError(
  message: string,
  status?: number,
  detail?: string,
): CloudError {
  const err = new Error(message) as CloudError;
  err.status = status;
  err.detail = detail;
  return err;
}

/** The base URL, without a trailing slash. */
export function normaliseBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

function headersFor(
  provider: CloudProvider,
  apiKey: string,
): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
    // Some gateways (llama.cpp's own server, for one) want the model in
    // the path rather than in the body.
    'X-Title': 'Evorez Ai',
    ...provider.headers,
  };
}

/**
 * Pull the provider's own words out of an error body.
 *
 * OpenAI-shaped errors put the explanation in `error.message`. Other
 * gateways use `message` or `detail`. Whatever is there is far more
 * useful than "the request failed".
 */
function explain(body: string): string | undefined {
  if (!body) return undefined;
  try {
    const parsed = JSON.parse(body);
    const err = parsed?.error;
    if (typeof err === 'string') return err;
    if (err?.message) return String(err.message);
    if (parsed?.message) return String(parsed.message);
    if (parsed?.detail) return String(parsed.detail);
  } catch {
    // Not JSON. A short slice of the body is still better than nothing.
  }
  const text = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  return text.length > 200 ? `${text.slice(0, 200)}…` : text;
}

/**
 * List the models a provider offers.
 *
 * A provider that does not implement `GET /models` is not an error —
 * it just means the model has to be typed in by hand, which the screen
 * allows.
 */
export async function listModels(
  providerId: ProviderId,
  apiKey: string,
  baseUrlOverride?: string,
): Promise<CloudModel[]> {
  const provider = providerById(providerId);
  if (!provider) throw cloudError('Unknown provider.');
  if (!apiKey.trim()) throw cloudError('No API key yet.');

  const base = normaliseBaseUrl(baseUrlOverride || provider.baseUrl);
  const url = `${base}/models`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: headersFor(provider, apiKey.trim()),
    });
  } catch (err) {
    throw cloudError(
      `Could not reach ${provider.name}. ${(err as Error).message}`,
    );
  }

  const body = await response.text();

  if (!response.ok) {
    const detail = explain(body);
    throw cloudError(
      detail
        ? `${provider.name} refused the request: ${detail}`
        : `${provider.name} answered ${response.status}.`,
      response.status,
      detail,
    );
  }

  let parsed: any;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw cloudError(`${provider.name} sent something that is not JSON.`);
  }

  const list: any[] = Array.isArray(parsed?.data)
    ? parsed.data
    : Array.isArray(parsed?.models)
      ? parsed.models
      : [];

  return list
    .map(item => {
      const id = String(item?.id ?? item?.name ?? '').trim();
      if (!id) return null;
      const contextLength =
        Number(item?.context_length ?? item?.contextLength ?? item?.max_context_length) ||
        undefined;
      const promptPrice = Number(item?.pricing?.prompt);
      const completionPrice = Number(item?.pricing?.completion);
      const hasPrompt =
        item?.pricing?.prompt !== undefined && Number.isFinite(promptPrice);
      const hasCompletion =
        item?.pricing?.completion !== undefined &&
        Number.isFinite(completionPrice);
      const pricing: CloudModel['pricing'] = hasPrompt
        ? {
            promptPerToken: promptPrice,
            ...(hasCompletion
              ? { completionPerToken: completionPrice }
              : {}),
          }
        : undefined;
      const modalities: unknown =
        item?.architecture?.input_modalities ??
        item?.capabilities?.input_modalities ??
        item?.input_modalities;
      const saysVision = Array.isArray(modalities)
        ? modalities.includes('image')
        : undefined;
      const capabilities = item?.capabilities ?? {};
      const saysTools =
        typeof capabilities?.tools === 'boolean'
          ? capabilities.tools
          : Array.isArray(capabilities?.tools)
            ? capabilities.tools.includes('function') || capabilities.tools.includes('tool_calls')
            : undefined;
      const saysReasoning =
        typeof capabilities?.reasoning === 'boolean'
          ? capabilities.reasoning
          : Array.isArray(capabilities?.reasoning)
            ? capabilities.reasoning.includes('reasoning')
            : undefined;
      return {
        id,
        name: String(item?.name ?? item?.id ?? id),
        ...(item?.alias ? { alias: String(item.alias) } : {}),
        ...(contextLength ? { contextLength } : {}),
        ...(saysVision !== undefined ? { vision: saysVision } : {}),
        ...(saysTools !== undefined ? { tools: saysTools } : {}),
        ...(saysReasoning !== undefined ? { reasoning: saysReasoning } : {}),
        ...(pricing ? { pricing } : {}),
      } satisfies CloudModel;
    })
    .filter((m): m is CloudModel => m !== null);
}

/**
 * Check that a key works, without spending anything.
 *
 * `GET /models` is the cheapest thing a provider will do, and it fails
 * with 401 when the key is wrong — which is exactly what a person wants
 * to know before they paste a key into the app.
 */
export async function testProvider(
  providerId: ProviderId,
  apiKey: string,
  baseUrlOverride?: string,
): Promise<{ ok: boolean; message: string; models?: number }> {
  const provider = providerById(providerId);
  if (!provider) return { ok: false, message: 'Unknown provider.' };
  if (!apiKey.trim()) return { ok: false, message: 'No API key yet.' };

  try {
    const models = await listModels(providerId, apiKey, baseUrlOverride);
    return {
      ok: true,
      message: models.length
        ? `Connected. ${models.length} model${models.length === 1 ? '' : 's'}.`
        : 'Connected. The provider did not list any models — type one in.',
      models: models.length,
    };
  } catch (err) {
    const e = err as CloudError;
    if (e.status === 401 || e.status === 403) {
      return { ok: false, message: 'The key was refused. Check it and try again.' };
    }
    if (e.status === 402) {
      return {
        ok: false,
        message: 'The provider wants a paid plan for this key.',
      };
    }
    if (e.status === 404) {
      return {
        ok: false,
        message: 'No models at that address. Check the base URL.',
      };
    }
    return { ok: false, message: e.message };
  }
}

export type CloudContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export type ChatRequest = {
  providerId: ProviderId;
  apiKey: string;
  baseUrl?: string;
  model: string;
  messages: Array<{ role: string; content: string | CloudContentPart[] }>;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  signal?: { aborted: boolean };
};

/**
 * One chat turn, streamed.
 *
 * `onDelta` is called with each piece of text as it arrives.
 */
export type CloudStreamMetadata = {
  model?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
};

export async function streamChat(
  request: ChatRequest,
  onDelta: (text: string) => void,
  onMetadata?: (metadata: CloudStreamMetadata) => void,
): Promise<string> {
  const provider = providerById(request.providerId);
  if (!provider) throw cloudError('Unknown provider.');
  if (!request.apiKey.trim()) throw cloudError('No API key for this provider.');

  const base = normaliseBaseUrl(request.baseUrl || provider.baseUrl);
  const url = `${base}/chat/completions`;

  const body = JSON.stringify({
    model: request.model,
    messages: request.messages,
    stream: true,
    ...(request.temperature !== undefined
      ? { temperature: request.temperature }
      : {}),
    ...(request.topP !== undefined ? { top_p: request.topP } : {}),
    ...(request.maxTokens !== undefined
      ? { max_tokens: request.maxTokens }
      : {}),
  });

  let full = '';
  const metadata: CloudStreamMetadata = {};

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let pending = '';
    let sawAnyFrame = false;
    // How much of `responseText` has already been read.
    //
    // XHR's `responseText` is the *whole* body so far, not the new
    // part: every progress event repeats everything that came before.
    // Reading it whole each time would hand the same tokens over
    // again and again.
    let consumed = 0;

    const fail = (err: CloudError) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const handleFrame = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (!trimmed.startsWith('data:')) return;
      const payload = trimmed.slice(5).trim();
      if (!payload) return;
      if (payload === '[DONE]') {
        if (!settled) {
          settled = true;
          resolve();
        }
        return;
      }
      try {
        const parsed = JSON.parse(payload);
        if (typeof parsed?.model === 'string' && parsed.model) {
          metadata.model = parsed.model;
        }
        const usage = parsed?.usage;
        if (usage && typeof usage === 'object') {
          metadata.usage = {
            ...(Number.isFinite(Number(usage.prompt_tokens))
              ? { promptTokens: Number(usage.prompt_tokens) }
              : {}),
            ...(Number.isFinite(Number(usage.completion_tokens))
              ? { completionTokens: Number(usage.completion_tokens) }
              : {}),
            ...(Number.isFinite(Number(usage.total_tokens))
              ? { totalTokens: Number(usage.total_tokens) }
              : {}),
          };
        }
        const choice = parsed?.choices?.[0];
        const piece =
          choice?.delta?.content ??
          (typeof choice?.message?.content === 'string'
            ? choice.message.content
            : '');
        if (piece) {
          sawAnyFrame = true;
          full += piece;
          onDelta(piece);
        }
        if (parsed?.error) {
          fail(
            cloudError(
              explain(JSON.stringify(parsed)) ??
                'The provider reported an error mid-stream.',
            ),
          );
        }
      } catch {
        // A frame that is not JSON is not worth stopping for — the
        // provider may send keep-alive comments.
      }
    };

    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${request.apiKey.trim()}`);
    for (const [key, value] of Object.entries(provider.headers ?? {})) {
      xhr.setRequestHeader(key, value);
    }

    xhr.onprogress = () => {
      if (settled) return;
      const text = xhr.responseText ?? '';
      // Only the part that has not been read yet.
      const chunk = text.slice(consumed);
      if (!chunk) return;
      consumed = text.length;
      pending += chunk;

      // Only whole lines are frames; the last one may still be arriving.
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) handleFrame(line);
    };

    xhr.onload = () => {
      if (settled) return;

      // Whatever is left is the last frame, which had no newline.
      if (pending) handleFrame(pending);

      if (xhr.status >= 200 && xhr.status < 300) {
        if (!sawAnyFrame && !full) {
          fail(
            cloudError(
              'The provider answered but sent no text. The model may not ' +
                'be available on this plan.',
            ),
          );
          return;
        }
        settled = true;
        resolve();
        return;
      }

      const detail = explain(xhr.responseText ?? '');
      fail(
        cloudError(
          detail
            ? `${provider.name} refused the request: ${detail}`
            : `${provider.name} answered ${xhr.status}.`,
          xhr.status,
          detail,
        ),
      );
    };

    xhr.onerror = () => {
      fail(
        cloudError(
          `Could not reach ${provider.name}. Check the connection and the ` +
            'base URL.',
        ),
      );
    };

    xhr.ontimeout = () => {
      fail(cloudError('The provider did not answer in time.'));
    };

    // A long one: a slow free model can take a while to say the first
    // word.
    xhr.timeout = 120_000;

    xhr.send(body);

    // The caller can stop a turn by flipping the signal.
    const watch = setInterval(() => {
      if (request.signal?.aborted && !settled) {
        settled = true;
        clearInterval(watch);
        xhr.abort();
        resolve();
      }
    }, 150);
    const clear = () => clearInterval(watch);
    xhr.addEventListener('loadend', clear);
  });

  onMetadata?.({ ...metadata });
  return full;
}
