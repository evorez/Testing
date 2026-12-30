import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  parseCheckpoint,
  type AgentCheckpoint,
} from '../agent/plan';

const KEY = 'phoneai.agentCheckpoints.v1';
const MAX_CHECKPOINTS = 20;

/** Read without hiding storage or JSON failures from a persistence caller. */
async function readCheckpointsOrThrow(): Promise<AgentCheckpoint[]> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('Stored agent checkpoints are not a list.');
  }
  return parsed
    .map(parseCheckpoint)
    .filter((checkpoint): checkpoint is AgentCheckpoint => !!checkpoint)
    .slice(0, MAX_CHECKPOINTS);
}

export async function loadCheckpoints(): Promise<AgentCheckpoint[]> {
  try {
    return await readCheckpointsOrThrow();
  } catch {
    return [];
  }
}

/** Strict variant used by ChatScreen when it needs to report read failures. */
export async function loadCheckpointsStrict(): Promise<AgentCheckpoint[]> {
  return readCheckpointsOrThrow();
}

export async function saveCheckpoint(
  records: AgentCheckpoint[],
  checkpoint: AgentCheckpoint,
): Promise<AgentCheckpoint[]> {
  const valid = parseCheckpoint(checkpoint);
  if (!valid) {
    throw new Error('The agent checkpoint is invalid and was not saved.');
  }
  // Merge the caller's recovery state with the latest persisted list. The
  // newer updatedAt wins for the same turn, so a stale screen cannot overwrite
  // a newer interruption while a newer caller update is not discarded.
  const current = await readCheckpointsOrThrow();
  const byTurn = new Map<string, AgentCheckpoint>();
  for (const record of [...current, ...records]) {
    const parsed = parseCheckpoint(record);
    if (!parsed) continue;
    const previous = byTurn.get(parsed.turnId);
    if (!previous || parsed.updatedAt >= previous.updatedAt) {
      byTurn.set(parsed.turnId, parsed);
    }
  }
  byTurn.set(valid.turnId, valid);
  const next = [
    valid,
    ...Array.from(byTurn.values()).filter(record => record.turnId !== valid.turnId),
  ].slice(0, MAX_CHECKPOINTS);
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch (error) {
    throw new Error(
      `Checkpoint could not be saved: ${(error as Error).message || 'storage unavailable'}`,
    );
  }
  return next;
}

export async function clearCheckpoint(turnId: string): Promise<void> {
  const records = await loadCheckpoints();
  const next = records.filter(record => record.turnId !== turnId);
  try {
    if (next.length) await AsyncStorage.setItem(KEY, JSON.stringify(next));
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // Best effort only; chat history is never used as a recovery fallback.
  }
}
