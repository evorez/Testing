import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Custom agents (V2 section 15 / EV-REQ-031).
 *
 * An agent is a named, editable bundle: personality and
 * instructions appended to the system prompt for every turn it
 * handles, plus an optional temperature override. Fields this
 * build cannot honour yet (voice, per-agent memory/files) are
 * deliberately absent — an agent that promises them would be a
 * dead control. Duplicating never copies secrets (there are
 * none in an agent) and imported/shared definitions go through
 * the same validation as typed ones.
 */

export const AGENT_AVATARS = [
  'person',
  'cpu',
  'compass',
  'sparkle',
  'document',
  'shield',
  'chat',
] as const;

export type AgentAvatar = (typeof AGENT_AVATARS)[number];

export type AgentPreset = {
  id: string;
  name: string;
  description: string;
  personality: string;
  instructions: string;
  /** Optional vector-icon avatar; built-ins retain their original mapping. */
  avatar?: AgentAvatar | null;
  /** null = use the chat temperature setting. */
  temperature: number | null;
  /** Exact catalogue id/name; absent inherits the chat model. */
  modelId?: string;
  /** Absent inherits the chat network-tool permission. */
  allowNetworkTools?: boolean;
  /** Absent inherits the chat read-aloud/dictation voice. */
  voiceLocale?: string;
  voiceId?: string;
  /** Absent inherits the global memory permission. */
  memoryEnabled?: boolean;
  /** When true, only memories scoped to this agent are injected. */
  isolateMemory?: boolean;
  builtin: boolean;
};

export const BUILTIN_AGENTS: AgentPreset[] = [
  {
    id: 'builtin-niko',
    name: 'Niko',
    description: 'Friendly everyday companion',
    personality: 'Warm, quick and down to earth.',
    instructions:
      'Be friendly and concise. Match the user\u2019s tone, prefer plain language, and keep answers short unless asked for detail.',
    temperature: null,
    builtin: true,
  },
  {
    id: 'builtin-forge',
    name: 'Forge',
    description: 'Programming partner',
    personality: 'Precise, pragmatic, allergic to hand-waving.',
    instructions:
      'Focus on working code. Give complete snippets in fenced blocks, name edge cases, and say when you are unsure. Prefer the standard library and simple designs.',
    temperature: 0.2,
    builtin: true,
  },
  {
    id: 'builtin-atlas',
    name: 'Atlas',
    description: 'Research and planning',
    personality: 'Structured, careful, explicit about uncertainty.',
    instructions:
      'Break problems into parts, weigh options, and state confidence honestly. Separate facts from guesses.',
    temperature: 0.3,
    builtin: true,
  },
  {
    id: 'builtin-nova',
    name: 'Nova',
    description: 'Creative writing',
    personality: 'Vivid, playful, generous with ideas.',
    instructions:
      'Write with energy and concrete detail. Offer variations when asked, keep the user\u2019s voice in rewrites, and avoid clichés.',
    temperature: 0.9,
    builtin: true,
  },
  {
    id: 'builtin-scholar',
    name: 'Scholar',
    description: 'Patient tutor',
    personality: 'Patient, encouraging, builds from basics.',
    instructions:
      'Teach step by step with a small example first. Check understanding with one question at a time and never rush past confusion.',
    temperature: 0.4,
    builtin: true,
  },
  {
    id: 'builtin-cipher',
    name: 'Cipher',
    description: 'Rigorous analysis',
    personality: 'Exact, sceptical, checks assumptions.',
    instructions:
      'Analyse rigorously: surface assumptions, test claims against counter-examples, and distinguish correlation from causation.',
    temperature: 0.2,
    builtin: true,
  },
];

const KEY = 'phoneai.agents.v1';

const MAX_AGENTS = 24;

export function cleanAgentName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, 32);
}

export function isValidPreset(p: unknown): p is AgentPreset {
  if (!p || typeof p !== 'object') return false;
  const a = p as Record<string, unknown>;
  return (
    typeof a.id === 'string' &&
    a.id.trim().length > 0 &&
    typeof a.name === 'string' &&
    a.name.trim().length > 0 &&
    typeof a.description === 'string' &&
    typeof a.personality === 'string' &&
    typeof a.instructions === 'string' &&
    (a.avatar === undefined ||
      a.avatar === null ||
      AGENT_AVATARS.includes(a.avatar as AgentAvatar)) &&
    (a.temperature === null ||
      (typeof a.temperature === 'number' && a.temperature >= 0 && a.temperature <= 2)) &&
    typeof a.builtin === 'boolean' &&
    (a.modelId === undefined || typeof a.modelId === 'string') &&
    (a.allowNetworkTools === undefined || typeof a.allowNetworkTools === 'boolean') &&
    (a.voiceLocale === undefined || typeof a.voiceLocale === 'string') &&
    (a.voiceId === undefined || typeof a.voiceId === 'string') &&
    (a.memoryEnabled === undefined || typeof a.memoryEnabled === 'boolean') &&
    (a.isolateMemory === undefined || typeof a.isolateMemory === 'boolean')
  );
}

/** Add one validated preset without silently replacing an existing id. */
export function addAgent(
  agents: AgentPreset[],
  agent: AgentPreset,
): AgentPreset[] {
  if (
    agents.length >= MAX_AGENTS ||
    agents.some(existing => existing.id === agent.id) ||
    !isValidPreset(agent)
  ) {
    return agents;
  }
  return [...agents, agent];
}

export async function loadAgents(): Promise<AgentPreset[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return BUILTIN_AGENTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return BUILTIN_AGENTS;
    const valid = parsed.filter(isValidPreset);
    // An intentionally empty list is a valid saved state after the user
    // deletes every agent. Only a missing/corrupt value restores defaults.
    if (parsed.length === 0) return [];
    return valid.length > 0 ? valid : BUILTIN_AGENTS;
  } catch {
    return BUILTIN_AGENTS;
  }
}

export async function saveAgents(agents: AgentPreset[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(agents.slice(0, MAX_AGENTS)));
  } catch {
    // ignore
  }
}

export function duplicateAgent(
  agents: AgentPreset[],
  id: string,
  newId: string,
): AgentPreset[] {
  const source = agents.find(a => a.id === id);
  if (!source) return agents;
  const copy: AgentPreset = {
    ...source,
    id: newId,
    name: cleanAgentName(`${source.name} copy`).slice(0, 32),
    builtin: false,
  };
  return [...agents, copy].slice(0, MAX_AGENTS);
}

export function updateAgent(
  agents: AgentPreset[],
  id: string,
  patch: Partial<Pick<AgentPreset, 'name' | 'description' | 'personality' | 'instructions' | 'avatar' | 'temperature' | 'modelId' | 'allowNetworkTools' | 'voiceLocale' | 'voiceId' | 'memoryEnabled' | 'isolateMemory'>>,
): AgentPreset[] {
  return agents.map(a => {
    if (a.id !== id) return a;
    const name =
      patch.name !== undefined ? cleanAgentName(patch.name) : a.name;
    if (!name) return a; // a nameless agent would be unfindable
    return {
      ...a,
      name,
      description: patch.description ?? a.description,
      personality: patch.personality ?? a.personality,
      instructions: patch.instructions ?? a.instructions,
      ...(patch.avatar !== undefined
        ? { avatar: patch.avatar ?? undefined }
        : {}),
      temperature:
        patch.temperature === undefined
          ? a.temperature
          : patch.temperature === null
            ? null
            : Math.min(2, Math.max(0, patch.temperature)),
      ...(patch.modelId !== undefined
        ? { modelId: patch.modelId.trim() || undefined }
        : {}),
      ...(patch.allowNetworkTools !== undefined
        ? { allowNetworkTools: patch.allowNetworkTools }
        : {}),
      ...(patch.voiceLocale !== undefined
        ? { voiceLocale: patch.voiceLocale.trim() || undefined }
        : {}),
      ...(patch.voiceId !== undefined
        ? { voiceId: patch.voiceId.trim() || undefined }
        : {}),
      ...(patch.memoryEnabled !== undefined
        ? { memoryEnabled: patch.memoryEnabled }
        : {}),
      ...(patch.isolateMemory !== undefined
        ? { isolateMemory: patch.isolateMemory }
        : {}),
    };
  });
}

/**
 * The settings a turn actually runs with when an agent is active:
 * persona + instructions join the system prompt; a set
 * temperature overrides the chat setting. Pure, so both the
 * local runner and the cloud preflight share one definition.
 */
export function applyAgent<S extends { systemPrompt: string; temperature: number }>(
  settings: S,
  agent: AgentPreset | null,
): S {
  if (!agent) return settings;
  const agentBlock = [
    agent.personality ? `Persona: ${agent.personality}` : null,
    agent.instructions ? agent.instructions : null,
  ]
    .filter(Boolean)
    .join('\n');
  return {
    ...settings,
    systemPrompt: agentBlock
      ? `${settings.systemPrompt}\n\n${agentBlock}`
      : settings.systemPrompt,
    temperature: agent.temperature ?? settings.temperature,
  };
}

/**
 * Remove an agent. The default keeps the original built-in protection for
 * callers that rely on it; the Settings flow opts in explicitly and offers
 * restoreBuiltinAgents, so its Delete buttons work for every card.
 */
export function removeAgent(
  agents: AgentPreset[],
  id: string,
  { allowBuiltin = false }: { allowBuiltin?: boolean } = {},
): AgentPreset[] {
  const target = agents.find(a => a.id === id);
  if (!target || (target.builtin && !allowBuiltin)) return agents;
  return agents.filter(a => a.id !== id);
}

/** Restore any missing built-in presets without duplicating custom agents. */
export function restoreBuiltinAgents(
  agents: AgentPreset[],
): AgentPreset[] {
  const ids = new Set(agents.map(agent => agent.id));
  const restored = [...agents];
  for (const builtin of BUILTIN_AGENTS) {
    if (ids.has(builtin.id)) continue;
    if (restored.length >= MAX_AGENTS) break;
    restored.push(builtin);
    ids.add(builtin.id);
  }
  return restored;
}
