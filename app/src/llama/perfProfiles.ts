/**
 * Performance profiles (V2 section 08 / EV-REQ-024.1).
 *
 * A profile is a named bundle over the three settings that actually
 * change inference on this build — threads, context size and max
 * new tokens. Nothing else is pretended: batch size is fixed by
 * the engine, and KV quantisation / FlashAttention / GPU offload
 * are not exposed by this llama.rn build (Settings says so, with
 * reasons, instead of offering dead toggles).
 *
 * Moving any slider switches the active profile to Custom, which
 * is the truthful label for hand-tuned values.
 */

export type PerfProfileId =
  | 'battery-saver'
  | 'balanced'
  | 'performance'
  | 'maximum'
  | 'custom';

export type PerfProfile = {
  id: Exclude<PerfProfileId, 'custom'>;
  label: string;
  blurb: string;
  threads: number;
  contextSize: number;
  maxTokens: number;
};

export const PERF_PROFILES: PerfProfile[] = [
  {
    id: 'battery-saver',
    label: 'Battery Saver',
    blurb: 'Fewer threads, small context — coolest and slowest.',
    threads: 2,
    contextSize: 1024,
    maxTokens: 256,
  },
  {
    id: 'balanced',
    label: 'Balanced',
    blurb: 'The everyday default.',
    threads: 4,
    contextSize: 2048,
    maxTokens: 512,
  },
  {
    id: 'performance',
    label: 'Performance',
    blurb: 'More threads and room; warmer and hungrier.',
    threads: 6,
    contextSize: 4096,
    maxTokens: 1024,
  },
  {
    id: 'maximum',
    label: 'Maximum',
    blurb: 'Everything the engine allows; battery cost is real.',
    threads: 8,
    contextSize: 8192,
    maxTokens: 2048,
  },
];

/** The engine clamps threads to 8; never ask for more than the cores. */
export function applyProfile(
  id: Exclude<PerfProfileId, 'custom'>,
  cores?: number,
): { threads: number; contextSize: number; maxTokens: number } {
  const profile = PERF_PROFILES.find(p => p.id === id) ?? PERF_PROFILES[1];
  const threadCap = Math.max(1, Math.min(8, cores ?? 8));
  return {
    threads: Math.min(profile.threads, threadCap),
    contextSize: profile.contextSize,
    maxTokens: profile.maxTokens,
  };
}

/**
 * Which named profile (if any) these exact values match. Used to
 * label settings saved before profiles existed — matching values
 * earn the name, everything else is honestly Custom.
 */
export function inferProfile(values: {
  threads: number;
  contextSize: number;
  maxTokens: number;
}): PerfProfileId {
  for (const p of PERF_PROFILES) {
    if (
      p.threads === values.threads &&
      p.contextSize === values.contextSize &&
      p.maxTokens === values.maxTokens
    ) {
      return p.id;
    }
  }
  return 'custom';
}

export function isPerfProfileId(v: unknown): v is PerfProfileId {
  return (
    v === 'battery-saver' ||
    v === 'balanced' ||
    v === 'performance' ||
    v === 'maximum' ||
    v === 'custom'
  );
}
