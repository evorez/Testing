/**
 * Benchmark protocol (V2 section 08 / EV-REQ-024.4, 025.6).
 *
 *   1. Runs are bounded (1..5), use the loaded-model completion,
 *      and tok/s comes from reported tokens ÷ elapsed — a run
 *      reporting no tokens is discarded, never estimated.
 *   2. Cancellation stops between runs and labels the partial.
 *   3. With no model loaded it refuses, honestly.
 *   4. Storage: per-model, capped, conditions kept, clearable.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  cancelBenchmark,
  runBenchmark,
  type BenchmarkConditions,
} from '../src/llama/benchmark';
import {
  appendBenchmark,
  clearBenchmarks,
  loadBenchmarks,
  median,
} from '../src/store/benchmarks';

const CONDITIONS: BenchmarkConditions = {
  modelId: 'qwen3-4b',
  threads: 4,
  contextSize: 2048,
  profile: 'balanced',
  cores: 8,
  ramMb: 8192,
};

async function tick(ms = 5): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
});

describe('runBenchmark', () => {
  it('records runs with conditions and a median', async () => {
    const progress: Array<{ done: number; total: number }> = [];
    const result = await runBenchmark(
      CONDITIONS,
      3,
      p => progress.push(p),
      async () => {
        await tick();
        return { tokens_predicted: 100 };
      },
    );
    expect(result.runs).toHaveLength(3);
    expect(result.modelId).toBe('qwen3-4b');
    expect(result.threads).toBe(4);
    expect(result.profile).toBe('balanced');
    expect(result.medianTps).toBe(median(result.runs.map(r => r.tps)));
    expect(result.bestTps).toBeGreaterThanOrEqual(result.medianTps);
    expect(result.thermal).toBeNull();
    expect(result.batteryLevel).toBeNull();
    expect(progress[progress.length - 1]).toEqual({ done: 3, total: 3 });
  });

  it('clamps the run count to the 1..5 bound', async () => {
    const result = await runBenchmark(CONDITIONS, 99, undefined, async () => {
      await tick();
      return { tokens_predicted: 10 };
    });
    expect(result.runs).toHaveLength(5);
  });

  it('discards runs that report no tokens instead of estimating', async () => {
    await expect(
      runBenchmark(CONDITIONS, 2, undefined, async () => ({})),
    ).rejects.toThrow(/no token counts/);
  });

  it('labels a cancelled run and keeps only finished runs', async () => {
    let calls = 0;
    const result = await runBenchmark(CONDITIONS, 5, undefined, async () => {
      await tick();
      calls += 1;
      if (calls === 2) cancelBenchmark();
      return { tokens_predicted: 50 };
    });
    expect(result.cancelled).toBe(true);
    expect(result.runs.length).toBeLessThan(5);
    expect(result.runs.length).toBeGreaterThanOrEqual(1);
  });

  it('refuses when no model is loaded', async () => {
    await expect(runBenchmark(CONDITIONS, 1)).rejects.toThrow(
      /No model is loaded/,
    );
  });
});

describe('benchmark storage', () => {
  it('keeps results per model and clears only that model', async () => {
    const fake = (id: string) => ({
      id,
      modelId: 'qwen3-4b',
      at: 1,
      runs: [{ tokens: 10, seconds: 1, tps: 10 }],
      medianTps: 10,
      bestTps: 10,
      threads: 4,
      contextSize: 2048,
      profile: 'balanced',
      cores: 8,
      ramMb: 8192,
      thermal: null,
      batteryLevel: null,
    });
    await appendBenchmark(fake('b1') as never);
    await appendBenchmark(fake('b2') as never);
    expect((await loadBenchmarks())['qwen3-4b']).toHaveLength(2);

    await clearBenchmarks('qwen3-4b');
    expect((await loadBenchmarks())['qwen3-4b']).toBeUndefined();
  });

  it('median handles even and odd counts', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBe(0);
  });
});
