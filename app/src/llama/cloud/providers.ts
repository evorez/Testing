/**
 * The cloud providers Evorez Ai can talk to.
 *
 * Every one of them speaks the same dialect: OpenAI's `/v1/chat/completions`,
 * with the same SSE stream of `delta` chunks. So one client covers all of
 * them, and the only thing that differs is the base URL and the key.
 *
 * The list is deliberately the "no card needed" end of the market. Every
 * entry below has a free tier that works without a payment method:
 *
 *   - OpenRouter  — hundreds of models, the `:free` ones cost nothing
 *   - FreeModel   — a million tokens a month, no card, no trial timer
 *   - Groq        — the free plan needs no card
 *   - Gemini      — AI Studio's free tier
 *   - Hugging Face — a small monthly credit on the inference router
 *   - NVIDIA      — the NIM preview endpoints
 *
 * Cerebras is in the list too, but honestly labelled: its credits are a
 * trial and it wants a payment method. Cloudflare is there for the same
 * reason — the endpoint needs an account id, so the base URL has to be
 * filled in by hand.
 *
 * The base URL is editable on every provider. These services move their
 * endpoints around, some of them are only reachable through a proxy, and
 * a person who knows what their gateway is should not have to wait for a
 * new build to point at it.
 */

import { cloudModelLooksVision } from '../images';
import type { ModelEntry } from '../../types';

export type ProviderId = string;

export type CloudProvider = {
  id: ProviderId;
  /** The name shown in the list. */
  name: string;
  /** Where to get a key. */
  signupUrl: string;
  /** The OpenAI-compatible base URL. */
  baseUrl: string;
  /** What the key looks like, so a paste can be checked. */
  keyHint: string;
  /** One line about what is free. */
  free: string;
  /** True when the free tier works without a payment method. */
  noCard: boolean;
  /** Extra headers the provider needs. */
  headers?: Record<string, string>;
};

export const CLOUD_PROVIDERS: CloudProvider[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    signupUrl: 'https://platform.openai.com/api-keys',
    baseUrl: 'https://api.openai.com/v1',
    keyHint: 'sk-…',
    free: 'Paid API usage; check OpenAI pricing before sending a prompt.',
    noCard: false,
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    signupUrl: 'https://console.anthropic.com/',
    baseUrl: 'https://api.anthropic.com/v1',
    keyHint: 'sk-ant-…',
    free: 'Paid API usage; the OpenAI compatibility layer has limitations.',
    noCard: false,
    headers: { 'anthropic-version': '2023-06-01' },
  },
  {
    id: 'xai',
    name: 'xAI',
    signupUrl: 'https://console.x.ai/',
    baseUrl: 'https://api.x.ai/v1',
    keyHint: 'xai-…',
    free: 'Paid API usage; check xAI pricing before sending a prompt.',
    noCard: false,
  },
  {
    id: 'mistral',
    name: 'Mistral',
    signupUrl: 'https://console.mistral.ai/',
    baseUrl: 'https://api.mistral.ai/v1',
    keyHint: '…',
    free: 'Paid API usage; check Mistral pricing before sending a prompt.',
    noCard: false,
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    signupUrl: 'https://platform.deepseek.com/',
    baseUrl: 'https://api.deepseek.com/v1',
    keyHint: 'sk-…',
    free: 'Paid API usage; check DeepSeek pricing before sending a prompt.',
    noCard: false,
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    signupUrl: 'https://www.perplexity.ai/settings/api',
    baseUrl: 'https://api.perplexity.ai',
    keyHint: 'pplx-…',
    free: 'Paid API usage; models may need to be entered manually.',
    noCard: false,
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    signupUrl: 'https://platform.minimax.io/',
    baseUrl: 'https://api.minimax.io/v1',
    keyHint: '…',
    free: 'Paid API usage; choose the endpoint for your account region.',
    noCard: false,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    signupUrl: 'https://openrouter.ai/keys',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyHint: 'sk-or-…',
    free: 'Every ":free" model costs nothing. 20 requests a minute, 50 a day.',
    noCard: true,
    headers: {
      // OpenRouter asks for these so a request can be attributed.
      'HTTP-Referer': 'https://github.com/evorez/Testing',
      'X-Title': 'Evorez Ai',
    },
  },
  {
    id: 'freemodel',
    name: 'FreeModel',
    signupUrl: 'https://freemodel.in/dashboard',
    baseUrl: 'https://freemodel.in/v1',
    keyHint: 'fm_…',
    free: 'A million tokens a month on the free models. No card.',
    noCard: true,
  },
  {
    id: 'groq',
    name: 'Groq',
    signupUrl: 'https://console.groq.com/keys',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyHint: 'gsk_…',
    free: 'The free plan needs no card. Fast on open models.',
    noCard: true,
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    signupUrl: 'https://aistudio.google.com/apikey',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyHint: 'AIza…',
    free: 'The AI Studio free tier. No card for the Flash models.',
    noCard: true,
  },
  {
    id: 'huggingface',
    name: 'Hugging Face',
    signupUrl: 'https://huggingface.co/settings/tokens',
    baseUrl: 'https://router.huggingface.co/v1',
    keyHint: 'hf_…',
    free: 'A small monthly credit on the inference router.',
    noCard: true,
  },
  {
    id: 'nvidia',
    name: 'NVIDIA',
    signupUrl: 'https://build.nvidia.com/',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    keyHint: 'nvapi-…',
    free: 'The NIM preview endpoints. No card.',
    noCard: true,
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    signupUrl: 'https://dash.cloudflare.com/profile/api-tokens',
    baseUrl: 'https://api.cloudflare.com/client/v4/ai/v1',
    keyHint: 'Cloudflare API token',
    free: 'Ten thousand Neurons a day. The URL needs your account id.',
    noCard: true,
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    signupUrl: 'https://cloud.cerebras.ai/',
    baseUrl: 'https://api.cerebras.ai/v1',
    keyHint: 'csk-…',
    free: 'Fastest hosted inference, but the credits are a trial and want a card.',
    noCard: false,
  },
  {
    id: 'custom',
    name: 'Custom endpoint',
    signupUrl: '',
    baseUrl: 'https://example.com/v1',
    keyHint: 'your key',
    free: 'Any OpenAI-compatible server — a gateway, a proxy, your own box.',
    noCard: true,
  },
];

export function providerById(id: ProviderId): CloudProvider | undefined {
  return CLOUD_PROVIDERS.find(p => p.id === id);
}

/** The id a cloud model gets in the model's catalogue. */
export function cloudModelId(providerId: ProviderId, modelId: string): string {
  return `cloud:${providerId}:${modelId}`;
}

/** True when this catalogue entry lives on a provider, not on the device. */
export function isCloudModelId(id: string): boolean {
  return id.startsWith('cloud:');
}

/**
 * A cloud model as the app's catalogue holds it.
 *
 * The catalogue holds local and cloud models together, so the picker,
 * the header and the composer's chip all work the same for both.
 */
export function cloudModelEntry(
  providerId: ProviderId,
  modelId: string,
  details?: {
    name?: string;
    alias?: string;
    vision?: boolean;
    tools?: boolean;
    reasoning?: boolean;
    contextLength?: number;
    pricing?: { promptPerToken?: number; completionPerToken?: number };
  },
): ModelEntry {
  return {
    id: cloudModelId(providerId, modelId),
    name: modelId,
    repo: `${providerId}/${modelId}`,
    file: modelId,
    params: '',
    quant: '',
    family: 'cloud',
    license: 'provider',
    uncensored: false,
    ...(details?.alias ? { alias: details.alias } : {}),
    ...(details?.contextLength ? { contextLength: details.contextLength } : {}),
    ...(details?.tools !== undefined ? { tools: details.tools } : {}),
    ...(details?.reasoning !== undefined ? { reasoning: details.reasoning } : {}),
    ...(details?.vision ?? cloudModelLooksVision(modelId)
      ? { vision: true }
      : {}),
    ...(details?.pricing || modelId.endsWith(':free')
      ? {
          free:
            modelId.endsWith(':free') ||
            (details?.pricing?.promptPerToken === 0 &&
              details?.pricing?.completionPerToken === 0),
        }
      : {}),
    cloud: { providerId, modelId },
  };
}

/**
 * The model id inside a cloud id.
 *
 * The provider id cannot contain a colon, so the first colon separates
 * the provider and everything after it is the model id — which may
 * itself contain colons, as OpenRouter's ":free" suffix does.
 */
export function parseCloudModelId(id: string): {
  providerId: string;
  modelId: string;
} | null {
  if (!isCloudModelId(id)) return null;
  const rest = id.slice('cloud:'.length);
  const at = rest.indexOf(':');
  if (at <= 0) return null;
  return { providerId: rest.slice(0, at), modelId: rest.slice(at + 1) };
}
