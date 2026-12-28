import { getContext, stopGeneration } from './engine';
import { median, type BenchmarkResult, type BenchmarkRun } from '../store/benchmarks';

/**
 * Bounded, opt-in local benchmark (V2 section 08 / EV-REQ-024.4,
 * section 09 / EV-REQ-025.6).
 *
 * Rules this module lives by:
 *  - Never auto-run. The caller is a button press, every time.
 *  - Local loaded model only. Cloud benchmarks would spend the
 *    user's money without a cost preview, so they do not exist.
 *  - Bounded: at most 5 runs of at most 128 tokens, temperature 0
 *    for repeatability, cancellable between and during runs.
 *  - A run without a reported token count is discarded, not
 *    estimated — tok/s comes from tokens_predicted and wall-clock
 *    elapsed only, the same formula the chat runner records.
 */

export type BenchmarkConditions = {
  modelId: string;
  threads: number;
  contextSize: number;
  profile: string;
  cores: number;
  ramMb: number;
};

type CompleteFn = (params: {
  messages: Array<{ role: string; content: string }>;
  n_predict: number;
  temperature: number;
}) => Promise<{ tokens_predicted?: number }>;

const PROMPT = [
  { role: 'system', content: 'You are a concise assistant.' },
  {
    role: 'user',
    content: 'Write a short paragraph about mountains and the weather.',
  },
];

let cancelled = false;

export function cancelBenchmark(): void {
  cancelled = true;
  void stopGeneration();
}

export type BenchmarkProgress = { done: number; total: number };

export async function runBenchmark(
  conditions: BenchmarkConditions,
  runs: number,
  onProgress?: (p: BenchmarkProgress) => void,
  completeFn?: CompleteFn,
): Promise<BenchmarkResult> {
  const total = Math.max(1, Math.min(5, Math.round(runs)));
  let complete = completeFn;
  if (!complete) {
    const ctx = getContext();
    if (!ctx) {
      throw new Error(
        'No model is loaded. Load a local model first — benchmarks run on this phone only.',
      );
    }
    complete = params => ctx.completion(params as never) as Promise<any>;
  }

  cancelled = false;
  const results: BenchmarkRun[] = [];
  let wasCancelled = false;

  for (let i = 0; i < total; i += 1) {
    if (cancelled) {
      wasCancelled = true;
      break;
    }
    // performance.now() resolves sub-millisecond runs that
    // Date.now() would round to zero and discard.
    const startedAt = performance.now();
    try {
      const result = await complete({
        messages: PROMPT,
        n_predict: 128,
        temperature: 0,
      });
      const seconds = (performance.now() - startedAt) / 1000;
      const tokens = Number(result?.tokens_predicted ?? 0);
      if (tokens > 0 && seconds > 0) {
        results.push({ tokens, seconds, tps: tokens / seconds });
      }
    } catch (err) {
      if (cancelled) {
        wasCancelled = true;
        break;
      }
      throw err;
    }
    onProgress?.({ done: results.length, total });
  }

  if (results.length === 0) {
    throw new Error(
      cancelled
        ? 'Benchmark cancelled before any run finished — nothing was recorded.'
        : 'The engine reported no token counts, so no speed could be measured. Nothing was recorded.',
    );
  }

  const tpsValues = results.map(r => r.tps);
  return {
    id: `b_${Date.now().toString(36)}`,
    modelId: conditions.modelId,
    at: Date.now(),
    runs: results,
    medianTps: median(tpsValues),
    bestTps: Math.max(...tpsValues),
    threads: conditions.threads,
    contextSize: conditions.contextSize,
    profile: conditions.profile,
    cores: conditions.cores,
    ramMb: conditions.ramMb,
    cancelled: wasCancelled || undefined,
    thermal: null,
    batteryLevel: null,
  };
}
