import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ChatMessage } from '../types';

const KEY = 'phoneai.conversations.v2';
const MAX_CONVERSATIONS = 100;

export type Conversation = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  /**
   * Where this conversation branched from (V2 section 16): the
   * source conversation and message. A branch is a new, independent
   * conversation cloned up to that message — a reference for
   * provenance, never a live link (the clone snapshots, like quotes).
   */
  branchFrom?: { conversationId: string; messageId: string };
  /** Project this chat is filed under (V2 section 16). */
  projectId?: string;
  /** Pinned conversations stay at the top without reordering the rest. */
  pinned?: boolean;
  /**
   * The agent explicitly bound to this conversation. Missing and null both
   * mean unbound; in particular, legacy records never inherit the global
   * active agent during migration.
   */
  agentId?: string | null;
  /** The assigned agent was deleted; reassignment is required before use. */
  agentAssignmentRequired?: boolean;
};

/**
 * Stable pinned-first ordering. Within each group the existing array order
 * is retained, so pinning never rearranges unrelated conversations.
 */
export function orderConversations<T extends { pinned?: boolean }>(
  conversations: T[],
): T[] {
  return [
    ...conversations.filter(conversation => conversation.pinned === true),
    ...conversations.filter(conversation => conversation.pinned !== true),
  ];
}

/**
 * Build the branch of `source` up to and including `messageId`.
 * Returns null when the message is not in the source. Messages are
 * shallow-copied so later edits in one conversation cannot rewrite
 * the other.
 */
export function branchMessages(
  source: Conversation,
  messageId: string,
  newId: string,
  now: number,
): Conversation | null {
  const index = source.messages.findIndex(m => m.id === messageId);
  if (index < 0) return null;
  return {
    id: newId,
    title: source.title,
    createdAt: now,
    updatedAt: now,
    messages: source.messages.slice(0, index + 1).map(m => ({ ...m })),
    ...(source.projectId !== undefined ? { projectId: source.projectId } : {}),
    ...(source.agentId !== undefined ? { agentId: source.agentId } : {}),
    ...(source.agentAssignmentRequired === true
      ? { agentAssignmentRequired: true }
      : {}),
    branchFrom: { conversationId: source.id, messageId },
  };
}

/**
 * Conversation store.
 *
 * Kept as a single key so a write is atomic — a half-written conversations
 * file would lose the user's history, which is the one thing they can't
 * get back (there's no cloud copy).
 *
 * Migrate a stored conversation without inventing ownership. Message objects
 * (including attachments, quotes, revisions and tool results) are retained;
 * only the optional agent metadata is normalized. Missing ownership remains
 * legacy-unbound; a malformed present binding requires explicit reassignment
 * rather than falling back to the global agent.
 */
export function migrateConversation(value: unknown): Conversation | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || !Array.isArray(record.messages)) {
    return null;
  }
  const migrated: Record<string, unknown> = { ...record };
  if (record.pinned === true) {
    migrated.pinned = true;
  } else {
    delete migrated.pinned;
  }
  const agentId = record.agentId;
  const hasAgentField = Object.prototype.hasOwnProperty.call(record, 'agentId');
  if (typeof agentId === 'string' && agentId.trim().length > 0) {
    migrated.agentId = agentId;
  } else if (agentId === null) {
    // Null is an explicit, verified unbound choice, not a legacy unknown.
    migrated.agentId = null;
  } else {
    delete migrated.agentId;
    // A present but malformed owner must not silently become an ordinary
    // unbound chat. Missing agentId remains the legacy-unbound case.
    if (hasAgentField) migrated.agentAssignmentRequired = true;
  }
  if (
    record.agentAssignmentRequired === true ||
    (hasAgentField &&
      agentId !== null &&
      (typeof agentId !== 'string' || agentId.trim().length === 0))
  ) {
    migrated.agentAssignmentRequired = true;
  } else {
    delete migrated.agentAssignmentRequired;
  }
  return migrated as unknown as Conversation;
}

export async function loadConversations(): Promise<Conversation[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return orderConversations(
      parsed
        .map(migrateConversation)
        .filter((conversation): conversation is Conversation => !!conversation),
    );
  } catch {
    return [];
  }
}

export async function saveConversations(
  conversations: Conversation[],
): Promise<void> {
  try {
    const trimmed = conversations.slice(0, MAX_CONVERSATIONS);
    await AsyncStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

/**
 * Render a conversation as a Markdown transcript for export.
 *
 * Faithful by construction: quotes render as attributed blocks with
 * the snapshot excerpt, stopped partials are marked stopped,
 * previous revisions are listed under the message they belong to,
 * and tool calls are named — an export must never look more
 * complete than the chat was.
 */
export function conversationToMarkdown(conv: Conversation): string {
  const lines: string[] = [
    `# ${conv.title}`,
    '',
    `_Exported from Evorez Ai · ${conv.messages.length} messages_`,
    '',
  ];
  if (conv.branchFrom) {
    lines.push(
      `_Branched from another chat at message ${conv.branchFrom.messageId}._`,
      '',
    );
  }
  for (const m of conv.messages) {
    const who =
      m.role === 'user'
        ? 'You'
        : m.role === 'tool'
          ? 'Tool'
          : (m.modelLabel ?? 'Evorez Ai');
    const suffix = m.stopped ? ' (stopped)' : m.isError ? ' (error)' : '';
    lines.push(`## ${who}${suffix}`, '');
    if (m.quote) {
      lines.push(`> Quoted from ${m.quote.authorLabel}:`);
      for (const qLine of m.quote.excerpt.split('\n')) {
        lines.push(`> ${qLine}`);
      }
      lines.push('');
    }
    lines.push(m.content, '');
    if (m.toolSourceUrl) {
      lines.push(`_Source: ${m.toolSourceUrl}_`, '');
    }
    if (m.toolCalls?.length) {
      lines.push(
        `_Tools used: ${m.toolCalls.map(c => c.name).join(', ')}_`,
        '',
      );
    }
    if (m.revisions?.length) {
      lines.push(`_Edited — ${m.revisions.length} previous version(s):_`, '');
      m.revisions.forEach((rev, i) => {
        lines.push(`${i + 1}. ${rev.replace(/\s+/g, ' ').trim()}`);
      });
      lines.push('');
    }
  }
  return lines.join('\n');
}

/** Build a conversation title from its first user message. */
export function titleFromMessage(message: string): string {
  const clean = message.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New chat';
  return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean;
}
