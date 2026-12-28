import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Benchmark result store (V2 section 08 / EV-REQ-024.4).
 *
 * Results are kept per model, newest first, capped — a phone is
 * not a lab archive. Every record carries the conditions it was
 * measured under (threads, context, profile, device cores/RAM),
 * because a tok/s number without conditions is advertising.
 * Thermal and battery were not measurable on this stack and are
 * recorded as null — unknown shown as unknown, never invented.
 */

export type BenchmarkRun = {
  tokens: number;
  seconds: number;
  tps: number;
};

export type BenchmarkResult = {
  id: string;
  modelId: string;
  at: number;
  runs: BenchmarkRun[];
  /** Median decode tok/s across the completed runs. */
  medianTps: number;
  bestTps: number;
  threads: number;
  contextSize: number;
  profile: string;
  cores: number;
  ramMb: number;
  cancelled?: boolean;
  thermal: null;
  batteryLevel: null;
};

const KEY = 'phoneai.benchmarks.v1';
const MAX_PER_MODEL = 20;

type StoreShape = Record<string, BenchmarkResult[]>;

export async function loadBenchmarks(): Promise<StoreShape> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function saveAll(store: StoreShape): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

export async function appendBenchmark(
  result: BenchmarkResult,
): Promise<BenchmarkResult[]> {
  const store = await loadBenchmarks();
  const list = [result, ...(store[result.modelId] ?? [])].slice(
    0,
    MAX_PER_MODEL,
  );
  store[result.modelId] = list;
  await saveAll(store);
  return list;
}

export async function clearBenchmarks(modelId: string): Promise<void> {
  const store = await loadBenchmarks();
  delete store[modelId];
  await saveAll(store);
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}
