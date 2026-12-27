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
};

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
    const trimmed = conversations.slice(0, MAX_CONVERSATIONS);
    await AsyncStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

/** Build a conversation title from its first user message. */
export function titleFromMessage(message: string): string {
  const clean = message.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New chat';
  return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean;
}
