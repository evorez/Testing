import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DocChunk } from '../llama/docIngest';

/**
 * Document library (V2 section 19 / EV-REQ-035.4, .9).
 *
 * Documents and their chunks live in one record: deleting a
 * document deletes its derived chunks with it — there is no
 * separate index to orphan. Caps keep the library phone-sized;
 * ingestion refuses more rather than evicting silently.
 */

export type StoredDocument = {
  id: string;
  name: string;
  createdAt: number;
  textLength: number;
  chunks: DocChunk[];
};

const KEY = 'phoneai.documents.v1';
export const MAX_DOCUMENTS = 8;

export async function loadDocuments(): Promise<StoredDocument[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is StoredDocument =>
        d != null &&
        typeof d.id === 'string' &&
        typeof d.name === 'string' &&
        Array.isArray(d.chunks),
    );
  } catch {
    return [];
  }
}

export async function saveDocuments(docs: StoredDocument[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(docs.slice(0, MAX_DOCUMENTS)));
  } catch {
    // ignore
  }
}

export function addDocument(
  docs: StoredDocument[],
  doc: StoredDocument,
): { docs: StoredDocument[]; ok: boolean; reason?: string } {
  if (docs.length >= MAX_DOCUMENTS) {
    return {
      docs,
      ok: false,
      reason: `The library holds ${MAX_DOCUMENTS} documents. Delete one before adding another.`,
    };
  }
  return { docs: [doc, ...docs], ok: true };
}

export function removeDocument(docs: StoredDocument[], id: string): StoredDocument[] {
  return docs.filter(d => d.id !== id);
}
