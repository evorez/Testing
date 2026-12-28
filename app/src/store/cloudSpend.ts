import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Estimated cloud-spend ledger (V2 section 12).
 *
 * One small record per cloud turn: token estimates and, when the
 * provider publishes pricing, an estimated cost. Unpriced turns are
 * recorded with `estimatedUsd: null` — counted, never costed at $0.
 * This is an estimate diary for the daily-limit gate, not billing.
 */

export type SpendRecord = {
  at: number;
  providerId: string;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  estimatedUsd: number | null;
};

const SPEND_KEY = 'phoneai.cloudSpend.v1';
const MAX_RECORDS = 500;

export function summarizeToday(
  records: SpendRecord[],
  now: number,
): { knownUsd: number; unpricedRequests: number; requests: number } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  let knownUsd = 0;
  let unpricedRequests = 0;
  let requests = 0;
  for (const r of records) {
    if (r.at < start.getTime()) continue;
    requests += 1;
    if (typeof r.estimatedUsd === 'number') knownUsd += r.estimatedUsd;
    else unpricedRequests += 1;
  }
  return { knownUsd, unpricedRequests, requests };
}

export async function loadSpend(): Promise<SpendRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(SPEND_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is SpendRecord =>
        !!r && typeof r.at === 'number' && typeof r.providerId === 'string',
    );
  } catch {
    return [];
  }
}

export async function recordSpend(
  records: SpendRecord[],
  record: SpendRecord,
): Promise<SpendRecord[]> {
  const next = [...records, record].slice(-MAX_RECORDS);
  try {
    await AsyncStorage.setItem(SPEND_KEY, JSON.stringify(next));
  } catch {
    // Best-effort: the send already happened; the ledger is advisory.
  }
  return next;
}
