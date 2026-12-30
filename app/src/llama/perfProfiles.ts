/**
 * The three user-facing inference profiles.
 *
 * A profile changes only values that this engine actually consumes:
 * CPU threads, context size and max new tokens. Sampling creativity and
 * cloud providers are deliberately not touched. Unsupported GPU, batch,
 * KV-cache and FlashAttention controls are described by Settings instead
 * of being presented as working switches.
 *
 * `balanced` and `maximum` remain accepted only as legacy stored values /
 * deprecated applyProfile inputs. They are not visible profile choices.
 */

export type PerfProfileId =
  | 'battery-saver'
  | 'default'
  | 'performance'
  | 'custom';

export type LegacyPerfProfileId = 'balanced' | 'maximum';
export type PrimaryPerfProfileId = Exclude<PerfProfileId, 'custom'>;

export type ProfileValues = {
  threads: number;
  contextSize: number;
  maxTokens: number;
};

export type PerfProfile = {
  id: PrimaryPerfProfileId;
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
    blurb: 'Conservative CPU and memory use for longer battery life.',
    threads: 2,
    contextSize: 1024,
    maxTokens: 256,
  },
  {
    id: 'default',
    label: 'Default',
    blurb: 'Balanced, device-aware runtime defaults for everyday use.',
    threads: 4,
    contextSize: 2048,
    maxTokens: 512,
  },
  {
    id: 'performance',
    label: 'Performance',
    blurb: 'The highest safe supported CPU and context configuration.',
    threads: 6,
    contextSize: 4096,
    maxTokens: 1024,
  },
];

const LEGACY_BALANCED: ProfileValues = {
  threads: 4,
  contextSize: 2048,
  maxTokens: 512,
};

const LEGACY_MAXIMUM: ProfileValues = {
  threads: 8,
  contextSize: 8192,
  maxTokens: 2048,
};

function threadCap(cores?: number, usableRamMb?: number): number {
  const coreCap = Math.max(1, Math.min(8, Math.round(cores ?? 4)));
  // Low-RAM devices get a conservative cap even when they report many
  // cores. The engine's memory preflight remains the final authority.
  if (usableRamMb != null && usableRamMb > 0 && usableRamMb < 2048) {
    return Math.min(coreCap, 2);
  }
  if (usableRamMb != null && usableRamMb > 0 && usableRamMb < 4096) {
    return Math.min(coreCap, 4);
  }
  return coreCap;
}

function contextCap(requested: number, usableRamMb?: number): number {
  if (usableRamMb == null || usableRamMb <= 0) return requested;
  if (usableRamMb < 2048) return Math.min(requested, 1024);
  if (usableRamMb < 4096) return Math.min(requested, 2048);
  if (usableRamMb < 8192) return Math.min(requested, 4096);
  return requested;
}

/**
 * Resolve a profile to real engine settings. The optional RAM argument is
 * the device's usable RAM in MB; unknown values use the ordinary preset.
 * Legacy inputs are retained for old callers, but never added to the UI.
 */
export function applyProfile(
  id: PrimaryPerfProfileId | LegacyPerfProfileId,
  cores?: number,
  usableRamMb?: number,
): ProfileValues {
  const profile =
    id === 'balanced'
      ? LEGACY_BALANCED
      : id === 'maximum'
        ? LEGACY_MAXIMUM
        : PERF_PROFILES.find(candidate => candidate.id === id) ??
          PERF_PROFILES[1];
  const contextSize = contextCap(profile.contextSize, usableRamMb);
  return {
    threads: Math.min(profile.threads, threadCap(cores, usableRamMb)),
    contextSize,
    // Never request more generated tokens than the selected context can
    // hold. This is a safety bound, not a sampling-creativity change.
    maxTokens: Math.min(profile.maxTokens, contextSize),
  };
}

function matches(values: ProfileValues, profile: ProfileValues): boolean {
  return (
    values.threads === profile.threads &&
    values.contextSize === profile.contextSize &&
    values.maxTokens === profile.maxTokens
  );
}

/** Infer a current profile only from an exact preset match. */
export function inferProfile(values: ProfileValues): PerfProfileId {
  for (const profile of PERF_PROFILES) {
    if (matches(values, profile)) return profile.id;
  }
  return 'custom';
}

/**
 * Migrate old profile labels without rewriting the user's numeric values.
 * The old Balanced preset is identical to Default, so an exact match can
 * safely become Default. Maximum had different values; retaining it as a
 * named current profile would be misleading, so it becomes Custom.
 */
export function migrateStoredProfile(
  value: unknown,
  values: ProfileValues,
): PerfProfileId {
  if (value === 'balanced') {
    return matches(values, LEGACY_BALANCED) ? 'default' : 'custom';
  }
  if (value === 'maximum') return 'custom';
  if (isPerfProfileId(value)) return value;
  return inferProfile(values);
}

export function isPerfProfileId(v: unknown): v is PerfProfileId {
  return (
    v === 'battery-saver' ||
    v === 'default' ||
    v === 'performance' ||
    v === 'custom'
  );
}
