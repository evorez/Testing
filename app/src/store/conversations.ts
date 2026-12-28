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
  /**
   * Temporary session (V2 section 18 / EV-REQ-034.6): lives in
   * memory only. saveConversations never writes it, and switching
   * away discards it.
   */
  ephemeral?: boolean;
};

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
    branchFrom: { conversationId: source.id, messageId },
  };
}

/**
 * Conversation store.
 *
 * Kept as a single key so a write is atomic — a half-written conversations
 * file would lose the user's history, which is the one thing they can't
 * get back (there's no cloud copy).
 */
export async function loadConversations(): Promise<Conversation[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Conversation[]) : [];
  } catch {
    return [];
  }
}

export async function saveConversations(
  conversations: Conversation[],
): Promise<void> {
  try {
    const trimmed = conversations
      .filter(c => !c.ephemeral)
      .slice(0, MAX_CONVERSATIONS);
    await AsyncStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

/** Build the side chat for "Ask another agent" (EV-REQ-044). */
export function askAgentAboutMessages(
  excerpt: { role: string; content: string; author?: string },
  newId: string,
  now: number,
): Conversation {
  const who = excerpt.role === 'user' ? 'You' : excerpt.author ?? 'Assistant';
  return {
    id: newId,
    title: `Ask about: ${excerpt.content.slice(0, 40)}`,
    createdAt: now,
    updatedAt: now,
    messages: [
      {
        id: `m_${now}_ask_src`,
        role: 'user',
        content:
          `I'd like another take on this ${excerpt.role} message ` +
          `from ${who}:\n\n${excerpt.content}`,
        createdAt: now,
      },
    ],
  };
}

export type ConversationMapEntry = {
  messageId: string;
  /** Index into the conversation's messages (for scrollToIndex). */
  index: number;
  role: string;
  /** Who produced it, in plain words. */
  author: string;
  /** One-line snippet identifying the message in the map. */
  label: string;
};

/**
 * Conversation map (V2 section 28 / EV-REQ-044): one entry per
 * message with a short identifying snippet, so a long chat can be
 * navigated by content instead of scrolling. Pure: the screen
 * supplies scroll/highlight behaviour.
 */
export function conversationMapEntries(
  messages: ChatMessage[],
): ConversationMapEntry[] {
  return messages.map((message, index) => {
    const firstLine =
      message.content.split('\n').map(l => l.trim()).find(Boolean) ?? '';
    const label = firstLine
      ? firstLine.length > 70
        ? `${firstLine.slice(0, 70)}…`
        : firstLine
      : '(empty message)';
    const author =
      message.role === 'user'
        ? 'You'
        : message.role === 'assistant'
          ? 'Assistant'
          : message.role === 'tool'
            ? (message.toolName ?? 'Tool')
            : 'System';
    return { messageId: message.id, index, role: message.role, author, label };
  });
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
