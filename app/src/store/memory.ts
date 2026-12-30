import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Personal memory (V2 section 18 / EV-REQ-034).
 *
 * Opt-in and local: nothing is remembered until the person turns
 * memory on and adds (or confirms) an entry. Entries are short
 * facts/instructions scoped global / project / agent. Secrets are
 * refused at the door — a memory store must never become a second,
 * quieter credential vault. Injection into the system prompt is
 * budgeted by characters, newest first; whatever does not fit is
 * simply not sent (and the UI says how many were sent).
 */

export type MemoryScope = 'global' | 'project' | 'agent';

export type MemoryEntry = {
  id: string;
  text: string;
  scope: MemoryScope;
  /** Project or agent id when scoped; undefined for global. */
  scopeId?: string;
  createdAt: number;
};

const KEY = 'phoneai.memory.v1';
export const MAX_MEMORIES = 200;
export const MAX_MEMORY_CHARS = 280;
export const INJECT_CHAR_BUDGET = 2000;

/**
 * Conservative secret sniffing. False positives are acceptable
 * here (the person can rephrase); false negatives are not.
 */
export function looksLikeSecret(text: string): boolean {
  const t = text.trim();
  if (/\b(?:sk|rk|pk|ghp|github_pat|xox[baprs]|AKIA)[-_a-zA-Z0-9]{8,}/.test(t)) return true;
  if (/api[_-]?key\s*[:=]/i.test(t)) return true;
  if (/password\s*[:=]/i.test(t)) return true;
  if (/bearer\s+[a-z0-9._-]{12,}/i.test(t)) return true;
  // Long opaque tokens (hex/base64-ish) standing alone.
  if (/\b[a-f0-9]{32,}\b/i.test(t)) return true;
  if (t.split(/\s+/).some(w => /^[A-Za-z0-9+/]{40,}={0,2}$/.test(w))) return true;
  if (/\b\d{13,19}\b/.test(t.replace(/[\s-]/g, '')) && /\d[ -]?(\d[ -]?){12,}\d/.test(t)) return true;
  return false;
}

export function cleanMemoryText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_MEMORY_CHARS);
}

export type AddResult =
  | { ok: true; entry: MemoryEntry }
  | { ok: false; reason: string };

export async function loadMemories(): Promise<MemoryEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is MemoryEntry =>
        m != null &&
        typeof m.id === 'string' &&
        typeof m.text === 'string' &&
        (m.scope === 'global' || m.scope === 'project' || m.scope === 'agent'),
    );
  } catch {
    return [];
  }
}

export async function saveMemories(entries: MemoryEntry[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(entries.slice(0, MAX_MEMORIES)));
  } catch {
    // ignore
  }
}

export function addMemory(
  entries: MemoryEntry[],
  text: string,
  scope: MemoryScope,
  scopeId: string | undefined,
  id: string,
  now: number,
): { entries: MemoryEntry[]; result: AddResult } {
  const clean = cleanMemoryText(text);
  if (!clean) return { entries, result: { ok: false, reason: 'Memory is empty.' } };
  if (looksLikeSecret(clean)) {
    return {
      entries,
      result: {
        ok: false,
        reason:
          'That looks like a secret (key, password or long token). Memories must never hold secrets — rephrase without it.',
      },
    };
  }
  if (entries.some(e => e.text === clean)) {
    return { entries, result: { ok: false, reason: 'Already remembered.' } };
  }
  const entry: MemoryEntry = { id, text: clean, scope, scopeId, createdAt: now };
  return { entries: [entry, ...entries].slice(0, MAX_MEMORIES), result: { ok: true, entry } };
}

export function removeMemory(entries: MemoryEntry[], id: string): MemoryEntry[] {
  return entries.filter(e => e.id !== id);
}

export function searchMemories(entries: MemoryEntry[], query: string): MemoryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter(e => e.text.toLowerCase().includes(q));
}

export type MemoryScopeContext = {
  projectId?: string;
  agentId?: string;
  agentOnly?: boolean;
};

/** The same scope predicate is used for injection and management views. */
export function memoriesForScope(
  entries: MemoryEntry[],
  ctx: MemoryScopeContext,
): MemoryEntry[] {
  return entries.filter(entry => {
    if (ctx.agentOnly) {
      return (
        !!ctx.agentId &&
        entry.scope === 'agent' &&
        entry.scopeId === ctx.agentId
      );
    }
    if (entry.scope === 'global') return true;
    if (entry.scope === 'project') return entry.scopeId === ctx.projectId;
    // Agent memories are private to their explicit owner. An unbound chat
    // must not receive them merely because its scopeId is absent.
    return !!ctx.agentId && entry.scopeId === ctx.agentId;
  });
}

/**
 * Which memories a turn may see, newest first, within budget:
 * globals always; project ones only in that project; agent ones
 * only under that agent.
 */
export function memoriesForTurn(
  entries: MemoryEntry[],
  ctx: MemoryScopeContext,
): { included: MemoryEntry[]; withheld: number } {
  const applicable = memoriesForScope(entries, ctx);
  const included: MemoryEntry[] = [];
  let used = 0;
  for (const e of applicable) {
    const cost = e.text.length + 2;
    if (used + cost > INJECT_CHAR_BUDGET && included.length > 0) break;
    included.push(e);
    used += cost;
  }
  return { included, withheld: applicable.length - included.length };
}

export function memoryBlock(included: MemoryEntry[]): string | null {
  if (included.length === 0) return null;
  const lines = included.map(e => `- ${e.text}`);
  return `Things the user asked you to remember:\n${lines.join('\n')}`;
}
