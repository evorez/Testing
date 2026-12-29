import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ModelEntry } from '../types';
import type { DownloadValidator } from '../llama/downloadTypes';

/**
 * Persistent download queue records (V2 section 07).
 *
 * Every download the person starts is recorded here and survives the
 * app being killed, the record is restored as "Interrupted". The
 * stable .part file is retained, so Retry can request the remaining
 * bytes with a Range request instead of starting over blindly.
 *
 * Pause is a native state too: the record remains paused while the
 * partial file and native job are retained. Records settle to
 * done/failed/cancelled; only records that still need attention are
 * kept across launches.
 */

export type QueueState =
  | 'queued'
  | 'active'
  | 'paused'
  | 'done'
  | 'failed'
  | 'cancelled'
  | 'interrupted';

export type QueueRecord = {
  /** `${repo}::${file}` — the same key the downloader dedupes on. */
  key: string;
  state: QueueState;
  /** Snapshot of the entry, enough to retry without the hub list. */
  model: {
    id: string;
    name: string;
    repo: string;
    file: string;
    sizeBytes?: number;
    sha256?: string;
  };
  received: number;
  total: number;
  /** Response validator retained for a conditional Range retry. */
  validator?: DownloadValidator;
  error?: string;
  updatedAt: number;
};

const QUEUE_KEY = 'phoneai.downloadQueue.v1';

export function queueKeyFor(repo: string, file: string): string {
  return `${repo}::${file}`;
}

export function recordFromModel(
  model: ModelEntry,
  state: QueueState,
): QueueRecord {
  return {
    key: queueKeyFor(model.repo, model.file),
    state,
    model: {
      id: model.id,
      name: model.name,
      repo: model.repo,
      file: model.file,
      sizeBytes: model.sizeBytes,
      sha256: model.sha256,
    },
    received: 0,
    total: model.sizeBytes ?? 0,
    updatedAt: Date.now(),
  };
}

/**
 * What a stored list means after a relaunch: anything left "active"
 * was cut off mid-flight (process death, reboot, force-stop) and is
 * honestly "interrupted", never silently restarted or forgotten.
 */
export function recoverQueue(records: QueueRecord[]): QueueRecord[] {
  return records.map(r =>
    r.state === 'active' || r.state === 'paused'
      ? { ...r, state: 'interrupted' as const }
      : r,
  );
}

export async function loadQueue(): Promise<QueueRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return recoverQueue(
      parsed.filter(
        (r): r is QueueRecord =>
          !!r &&
          typeof r.key === 'string' &&
          typeof r.state === 'string' &&
          !!r.model &&
          typeof r.model.repo === 'string' &&
          typeof r.model.file === 'string',
      ),
    );
  } catch {
    return [];
  }
}

export async function saveQueue(records: QueueRecord[]): Promise<void> {
  try {
    // Finished downloads do not need a record: the model file itself
    // is the evidence. Keeping them would grow storage forever.
    const kept = records.filter(r => r.state !== 'done');
    if (!kept.length) {
      await AsyncStorage.removeItem(QUEUE_KEY);
      return;
    }
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(kept));
  } catch {
    // Persistence is best-effort; a lost record never blocks a download.
  }
}

/** Insert or replace one record, persist, and return the new list. */
export async function upsertRecord(
  records: QueueRecord[],
  record: QueueRecord,
): Promise<QueueRecord[]> {
  const next = [
    record,
    ...records.filter(r => r.key !== record.key),
  ];
  await saveQueue(next);
  return next;
}

export async function removeRecord(
  records: QueueRecord[],
  key: string,
): Promise<QueueRecord[]> {
  const next = records.filter(r => r.key !== key);
  await saveQueue(next);
  return next;
}
