/**
 * Answer workbench (V2 section 28 / EV-REQ-044).
 *
 * An answer can be opened into an editable working document owned
 * by the user. The model never writes here directly — text enters
 * as a proposal draft (the answer as delivered, or text the user
 * pastes) and the user edits and saves versions by hand. Generated
 * code is never executed by this feature; exporting a version is
 * just writing a file the user asked for.
 *
 * Versioning is append-only: restoring an old version adds it as a
 * new version, so undo never destroys history.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'phoneai.workbench.v1';
const MAX_DOCS = 20;

export type WorkbenchVersion = {
  text: string;
  savedAt: number;
};

export type WorkbenchDoc = {
  id: string;
  conversationId: string;
  messageId: string;
  title: string;
  versions: WorkbenchVersion[];
  createdAt: number;
  updatedAt: number;
};

export async function loadWorkbenchDocs(): Promise<WorkbenchDoc[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is WorkbenchDoc =>
        !!d && typeof d === 'object' && Array.isArray((d as WorkbenchDoc).versions),
    );
  } catch {
    return [];
  }
}

export async function saveWorkbenchDocs(docs: WorkbenchDoc[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(docs.slice(0, MAX_DOCS)));
  } catch {
    // ignore — persistence is best-effort, the screen still works
  }
}

export function docForMessage(
  docs: WorkbenchDoc[],
  messageId: string,
): WorkbenchDoc | undefined {
  return docs.find(d => d.messageId === messageId);
}

export function createWorkbenchDoc(
  conversationId: string,
  message: { id: string; content: string },
  now: number,
  id: string,
): WorkbenchDoc {
  const firstLine =
    message.content.split('\n').map(l => l.trim()).find(Boolean) ?? '';
  return {
    id,
    conversationId,
    messageId: message.id,
    title: firstLine ? firstLine.slice(0, 48) : 'Untitled draft',
    versions: [{ text: message.content, savedAt: now }],
    createdAt: now,
    updatedAt: now,
  };
}

/** Append a version. Returns the same doc when text is unchanged. */
export function appendWorkbenchVersion(
  doc: WorkbenchDoc,
  text: string,
  now: number,
): WorkbenchDoc {
  const latest = doc.versions[doc.versions.length - 1];
  if (latest && latest.text === text) return doc;
  return {
    ...doc,
    versions: [...doc.versions, { text, savedAt: now }],
    updatedAt: now,
  };
}

/** Restore an old version by appending it as the newest (undo-safe). */
export function restoreWorkbenchVersion(
  doc: WorkbenchDoc,
  versionIndex: number,
  now: number,
): WorkbenchDoc {
  const target = doc.versions[versionIndex];
  if (!target) return doc;
  return appendWorkbenchVersion(doc, target.text, now);
}

/** Put a doc at the front (most recently touched first), capped. */
export function touchWorkbenchDoc(
  docs: WorkbenchDoc[],
  doc: WorkbenchDoc,
): WorkbenchDoc[] {
  return [doc, ...docs.filter(d => d.id !== doc.id)].slice(0, MAX_DOCS);
}
