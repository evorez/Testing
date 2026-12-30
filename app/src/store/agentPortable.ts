import {
  AGENT_AVATARS,
  cleanAgentName,
  type AgentAvatar,
  type AgentPreset,
} from './agents';
import { looksLikeSecret } from './memory';

export { AGENT_AVATARS } from './agents';
export type { AgentAvatar } from './agents';

export const AGENT_PORTABLE_FORMAT = 'evorez-agent' as const;
export const AGENT_PORTABLE_VERSION = 1 as const;

/** The fields that have real behavior in this app. Nothing else is portable. */
export type PortableAgentFields = {
  name: string;
  description: string;
  personality: string;
  instructions: string;
  temperature: number | null;
  avatar?: AgentAvatar;
  modelId?: string;
  voiceLocale?: string;
  voiceId?: string;
  allowNetworkTools?: boolean;
  memoryEnabled?: boolean;
  isolateMemory?: boolean;
};

export type AgentPortableEnvelope = {
  format: typeof AGENT_PORTABLE_FORMAT;
  version: typeof AGENT_PORTABLE_VERSION;
  agent: PortableAgentFields;
};

/** A parsed definition waiting for the owner to review its permissions. */
export type AgentImportDraft = PortableAgentFields;

export type AgentPermissionReview = {
  /** Must be true only after the person has reviewed the requested grants. */
  confirmed: boolean;
  allowNetworkTools: boolean;
  allowMemory: boolean;
};

export type AgentImportResult =
  | { ok: true; draft: AgentImportDraft }
  | { ok: false; error: string };

const FIELD_NAMES = [
  'name',
  'description',
  'personality',
  'instructions',
  'temperature',
  'avatar',
  'modelId',
  'voiceLocale',
  'voiceId',
  'allowNetworkTools',
  'memoryEnabled',
  'isolateMemory',
] as const;

const ENVELOPE_FIELDS = new Set(['format', 'version', 'agent']);
const AGENT_FIELDS = new Set<string>(FIELD_NAMES);
const TEXT_LIMITS: Record<string, number> = {
  name: 32,
  description: 500,
  personality: 2000,
  instructions: 8000,
  modelId: 300,
  voiceLocale: 50,
  voiceId: 200,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyFields(
  value: Record<string, unknown>,
  allowed: Set<string>,
): boolean {
  return Object.keys(value).every(key => allowed.has(key));
}

function validText(value: unknown, key: string): value is string {
  if (typeof value !== 'string') return false;
  const limit = TEXT_LIMITS[key] ?? 2000;
  if (value.length > limit) return false;
  // Do not turn an agent definition into a secondary credential store.
  return !looksLikeSecret(value);
}

function optionalString(
  value: unknown,
  key: string,
): string | undefined | null {
  if (value === undefined) return undefined;
  if (!validText(value, key)) return null;
  return value.trim();
}

function optionalBoolean(value: unknown): boolean | null | undefined {
  if (value === undefined || typeof value === 'boolean') return value;
  return null;
}

/**
 * Serialize through an explicit allowlist. In particular, do not spread an
 * AgentPreset or an untrusted object into the portable envelope: ids,
 * histories, memories, credentials and future unknown fields stay behind.
 */
export function agentToPortable(agent: AgentPreset): AgentPortableEnvelope {
  const fields: PortableAgentFields = {
    name: cleanAgentName(agent.name),
    description: agent.description,
    personality: agent.personality,
    instructions: agent.instructions,
    temperature: agent.temperature,
    ...(agent.avatar !== undefined && agent.avatar !== null
      ? { avatar: agent.avatar }
      : {}),
    ...(agent.modelId !== undefined ? { modelId: agent.modelId } : {}),
    ...(agent.voiceLocale !== undefined
      ? { voiceLocale: agent.voiceLocale }
      : {}),
    ...(agent.voiceId !== undefined ? { voiceId: agent.voiceId } : {}),
    ...(agent.allowNetworkTools !== undefined
      ? { allowNetworkTools: agent.allowNetworkTools }
      : {}),
    ...(agent.memoryEnabled !== undefined
      ? { memoryEnabled: agent.memoryEnabled }
      : {}),
    ...(agent.isolateMemory !== undefined
      ? { isolateMemory: agent.isolateMemory }
      : {}),
  };

  for (const key of ['name', 'description', 'personality', 'instructions'] as const) {
    const value = fields[key];
    if (
      typeof value !== 'string' ||
      !validText(value, key) ||
      (key === 'name' && !cleanAgentName(value))
    ) {
      throw new Error('This agent contains text that cannot be shared safely.');
    }
  }
  if (
    fields.avatar !== undefined &&
    !AGENT_AVATARS.includes(fields.avatar)
  ) {
    throw new Error('The agent avatar is not supported.');
  }
  for (const key of ['modelId', 'voiceLocale', 'voiceId'] as const) {
    const value = fields[key];
    if (value !== undefined && !validText(value, key)) {
      throw new Error(`The ${key} field cannot be shared safely.`);
    }
  }
  for (const key of [
    'allowNetworkTools',
    'memoryEnabled',
    'isolateMemory',
  ] as const) {
    const value = fields[key];
    if (value !== undefined && typeof value !== 'boolean') {
      throw new Error(`The ${key} permission must be true or false.`);
    }
  }
  if (
    fields.temperature !== null &&
    (!Number.isFinite(fields.temperature) ||
      fields.temperature < 0 ||
      fields.temperature > 2)
  ) {
    throw new Error('The agent temperature must be between 0 and 2.');
  }
  return {
    format: AGENT_PORTABLE_FORMAT,
    version: AGENT_PORTABLE_VERSION,
    agent: fields,
  };
}

export function serializeAgent(agent: AgentPreset): string {
  return JSON.stringify(agentToPortable(agent), null, 2);
}

/** Parse and validate an untrusted JSON definition without enabling it. */
export function parseAgentImport(input: string | unknown): AgentImportResult {
  let value: unknown = input;
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch {
      return { ok: false, error: 'The agent definition is not valid JSON.' };
    }
  }
  if (!isRecord(value)) {
    return { ok: false, error: 'The agent definition must be a JSON object.' };
  }
  if (!hasOnlyFields(value, ENVELOPE_FIELDS)) {
    return {
      ok: false,
      error: 'The definition contains unsupported fields. Credentials and private data cannot be imported.',
    };
  }
  if (
    value.format !== AGENT_PORTABLE_FORMAT ||
    value.version !== AGENT_PORTABLE_VERSION ||
    !isRecord(value.agent)
  ) {
    return {
      ok: false,
      error: 'This is not a supported Evorez agent definition.',
    };
  }
  if (!hasOnlyFields(value.agent, AGENT_FIELDS)) {
    return {
      ok: false,
      error: 'The definition contains unsupported fields. Credentials and private data cannot be imported.',
    };
  }

  const source = value.agent;
  const name = validText(source.name, 'name')
    ? cleanAgentName(source.name)
    : '';
  if (!name) {
    return { ok: false, error: 'Enter a valid agent name.' };
  }
  for (const key of ['description', 'personality', 'instructions'] as const) {
    if (!validText(source[key], key)) {
      return {
        ok: false,
        error: `The ${key} field is invalid or contains possible secret material.`,
      };
    }
  }
  const temperature = source.temperature;
  if (
    temperature !== null &&
    (typeof temperature !== 'number' ||
      !Number.isFinite(temperature) ||
      temperature < 0 ||
      temperature > 2)
  ) {
    return { ok: false, error: 'The agent temperature must be between 0 and 2.' };
  }
  if (
    source.avatar !== undefined &&
    !AGENT_AVATARS.includes(source.avatar as AgentAvatar)
  ) {
    return { ok: false, error: 'The agent avatar is not supported.' };
  }
  for (const key of ['modelId', 'voiceLocale', 'voiceId'] as const) {
    if (optionalString(source[key], key) === null) {
      return {
        ok: false,
        error: `The ${key} field is invalid or contains possible secret material.`,
      };
    }
  }
  for (const key of [
    'allowNetworkTools',
    'memoryEnabled',
    'isolateMemory',
  ] as const) {
    if (optionalBoolean(source[key]) === null) {
      return { ok: false, error: `The ${key} permission must be true or false.` };
    }
  }

  const draft: AgentImportDraft = {
    name,
    description: source.description as string,
    personality: source.personality as string,
    instructions: source.instructions as string,
    temperature: temperature as number | null,
    ...(source.avatar !== undefined
      ? { avatar: source.avatar as AgentAvatar }
      : {}),
    ...(source.modelId !== undefined
      ? { modelId: (source.modelId as string).trim() }
      : {}),
    ...(source.voiceLocale !== undefined
      ? { voiceLocale: (source.voiceLocale as string).trim() }
      : {}),
    ...(source.voiceId !== undefined
      ? { voiceId: (source.voiceId as string).trim() }
      : {}),
    ...(source.allowNetworkTools !== undefined
      ? { allowNetworkTools: source.allowNetworkTools as boolean }
      : {}),
    ...(source.memoryEnabled !== undefined
      ? { memoryEnabled: source.memoryEnabled as boolean }
      : {}),
    ...(source.isolateMemory !== undefined
      ? { isolateMemory: source.isolateMemory as boolean }
      : {}),
  };
  return { ok: true, draft };
}

/**
 * The only operation that turns a review draft into a usable preset.
 * Imported agents start with no inherited standing grants: network and
 * memory access require both the source request and an explicit review.
 * Imported memories are isolated by default; the owner can change that
 * later in the ordinary agent editor.
 */
export function approveAgentImport(
  draft: AgentImportDraft,
  review: AgentPermissionReview,
  id: string,
): AgentPreset | null {
  if (review.confirmed !== true || !id || typeof id !== 'string') return null;
  // Revalidate at the trust boundary and copy fields explicitly. A caller
  // cannot smuggle credentials or future fields through a typed draft.
  const parsed = parseAgentImport({
    format: AGENT_PORTABLE_FORMAT,
    version: AGENT_PORTABLE_VERSION,
    agent: draft,
  });
  if (!parsed.ok) return null;
  const safe = parsed.draft;
  return {
    id,
    name: cleanAgentName(safe.name),
    description: safe.description,
    personality: safe.personality,
    instructions: safe.instructions,
    temperature: safe.temperature ?? null,
    ...(safe.avatar ? { avatar: safe.avatar } : {}),
    ...(safe.modelId !== undefined ? { modelId: safe.modelId } : {}),
    ...(safe.voiceLocale !== undefined ? { voiceLocale: safe.voiceLocale } : {}),
    ...(safe.voiceId !== undefined ? { voiceId: safe.voiceId } : {}),
    allowNetworkTools:
      safe.allowNetworkTools === true && review.allowNetworkTools === true,
    memoryEnabled: safe.memoryEnabled === true && review.allowMemory === true,
    isolateMemory: true,
    builtin: false,
  };
}
