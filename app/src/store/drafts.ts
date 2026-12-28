import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QuoteRef } from '../types';

/**
 * Per-conversation composer drafts (V2 section 04).
 *
 * The draft text and its quote are stored together, keyed by
 * conversation, so rotation, backgrounding and process death do not
 * lose what someone was typing — and a quote can never leak into a
 * different conversation, because it is restored only into the chat
 * it was drafted in. Temporary-session semantics are a later
 * requirement; today every conversation is persistent.
 *
 * Storage is deliberately boring: one small JSON blob per
 * conversation under AsyncStorage, tolerant of corruption (a broken
 * draft loads as no draft rather than crashing the chat screen).
 */

export type StoredDraft = {
  text: string;
  quote: QuoteRef | null;
  savedAt: number;
};

export function draftKey(conversationId: string | null): string {
  return `evorez.draft.${conversationId ?? 'new'}`;
}

export async function loadDraft(
  conversationId: string | null,
): Promise<StoredDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(draftKey(conversationId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.text !== 'string') return null;
    return {
      text: parsed.text,
      quote: parsed.quote ?? null,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    };
  } catch {
    return null;
  }
}

export async function saveDraft(
  conversationId: string | null,
  draft: { text: string; quote: QuoteRef | null },
): Promise<void> {
  const key = draftKey(conversationId);
  if (!draft.text && !draft.quote) {
    await AsyncStorage.removeItem(key);
    return;
  }
  const stored: StoredDraft = {
    text: draft.text,
    quote: draft.quote,
    savedAt: Date.now(),
  };
  await AsyncStorage.setItem(key, JSON.stringify(stored));
}
