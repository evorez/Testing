/**
 * Device-fit rating for a model file (V2 sections 03/06).
 *
 * A rating in words, because "4.2 GB" is not an answer to "will this
 * run on my phone?". The estimate is deliberately simple and labelled
 * as an estimate: weights plus KV cache and runtime buffers are
 * approximated at 1.5× the file size — the same convention the model
 * cards used for their "~MB RAM" figure — compared against the RAM
 * the device probe reports as usable for a model.
 *
 *   comfortable  estimate uses at most 60% of usable RAM
 *   ok           estimate uses at most 90%
 *   tight        estimate fits, but leaves little headroom — a larger
 *                context or another app may push it over
 *   too-big      the weights alone exceed usable RAM (the same line
 *                the load guard in AppContext enforces)
 *   unknown      size or device memory not known yet — shown as
 *                unknown, never guessed
 *
 * The numbers behind the words are returned alongside, so a card can
 * show both without recomputing anything.
 */

export type FitLevel = 'comfortable' | 'ok' | 'tight' | 'too-big' | 'unknown';

export type FitRating = {
  level: FitLevel;
  /** Short human label, e.g. "Fits comfortably". Empty when unknown. */
  label: string;
  /** Estimated RAM the model needs (weights + KV + buffers), bytes. */
  requiredBytes: number;
  /** RAM the device probe reports as usable for a model, bytes. */
  usableBytes: number;
};

/** Weights + KV cache + buffers, as a multiple of the file size. */
export const FIT_MEMORY_FACTOR = 1.5;

export type FitEstimateOptions = {
  /** Context length used for the planning-only KV-cache estimate. */
  contextSize?: number;
  /** Bytes/token assumption; llama.cpp usage varies by architecture. */
  kvBytesPerToken?: number;
  /** Conservative runtime workspace allowance in bytes. */
  runtimeBufferBytes?: number;
  /** Fraction of usable RAM reserved for the OS and other apps. */
  osHeadroomFraction?: number;
};

export type FitBreakdown = FitRating & {
  weightsBytes: number;
  kvCacheBytes: number;
  runtimeBufferBytes: number;
  osHeadroomBytes: number;
  /** Human-readable assumptions, never presented as measured usage. */
  assumptions: string[];
};

/** Planning defaults, deliberately not represented as device measurements. */
export const FIT_KV_BYTES_PER_TOKEN = 2048;
export const FIT_RUNTIME_BUFFER_BYTES = 256 * 1024 * 1024;
export const FIT_OS_HEADROOM_FRACTION = 0.1;

/**
 * A transparent planning estimate with separate weights, KV-cache,
 * runtime-buffer and OS-headroom terms. The KV term is an assumption,
 * not a claim about a particular GGUF's layer count. Callers can supply
 * better architecture-specific values when they have them.
 */
export function fitEstimate(
  sizeBytes: number | undefined,
  usableRamBytes: number | undefined,
  options: FitEstimateOptions = {},
): FitBreakdown {
  const weightsBytes = sizeBytes && sizeBytes > 0 ? Math.round(sizeBytes) : 0;
  const usableBytes = usableRamBytes && usableRamBytes > 0
    ? Math.round(usableRamBytes)
    : 0;
  const contextSize = Math.max(
    0,
    Math.round(options.contextSize ?? 2048),
  );
  const kvBytesPerToken = Math.max(
    0,
    options.kvBytesPerToken ?? FIT_KV_BYTES_PER_TOKEN,
  );
  const runtimeBufferBytes = Math.max(
    0,
    Math.round(options.runtimeBufferBytes ?? FIT_RUNTIME_BUFFER_BYTES),
  );
  const osHeadroomFraction = Math.min(
    0.5,
    Math.max(0, options.osHeadroomFraction ?? FIT_OS_HEADROOM_FRACTION),
  );
  const kvCacheBytes = Math.round(contextSize * kvBytesPerToken);
  const osHeadroomBytes = Math.round(usableBytes * osHeadroomFraction);
  const requiredBytes = weightsBytes + kvCacheBytes + runtimeBufferBytes;
  const effectiveUsableBytes = Math.max(0, usableBytes - osHeadroomBytes);
  const assumptions = [
    'Planning estimate only; actual llama.cpp memory use is device and model dependent.',
    `KV cache assumes ${contextSize.toLocaleString()} context tokens at ${kvBytesPerToken.toLocaleString()} bytes/token.`,
    `Runtime workspace allowance is ${runtimeBufferBytes.toLocaleString()} bytes.`,
    `OS/other-app headroom reserve is ${Math.round(osHeadroomFraction * 100)}% of reported usable RAM.`,
  ];

  if (!weightsBytes || !usableBytes) {
    return {
      level: 'unknown',
      label: '',
      requiredBytes,
      usableBytes,
      weightsBytes,
      kvCacheBytes,
      runtimeBufferBytes,
      osHeadroomBytes,
      assumptions,
    };
  }

  let level: FitLevel;
  let label: string;
  if (weightsBytes + runtimeBufferBytes > effectiveUsableBytes) {
    level = 'too-big';
    label = 'Too big for this phone';
  } else if (requiredBytes <= effectiveUsableBytes * 0.6) {
    level = 'comfortable';
    label = 'Fits comfortably';
  } else if (requiredBytes <= effectiveUsableBytes * 0.9) {
    level = 'ok';
    label = 'Should fit';
  } else if (requiredBytes <= effectiveUsableBytes) {
    level = 'tight';
    label = 'Tight fit';
  } else {
    // Weights alone fit, but the complete planning estimate does not.
    // Keep the words distinct from the hard load-guard condition.
    level = 'tight';
    label = 'Tight fit — reduce context';
  }

  return {
    level,
    label,
    requiredBytes,
    usableBytes,
    weightsBytes,
    kvCacheBytes,
    runtimeBufferBytes,
    osHeadroomBytes,
    assumptions,
  };
}

export function fitRating(
  sizeBytes: number | undefined,
  usableRamBytes: number | undefined,
): FitRating {
  const requiredBytes = Math.round((sizeBytes ?? 0) * FIT_MEMORY_FACTOR);
  const usableBytes = usableRamBytes ?? 0;

  if (!sizeBytes || sizeBytes <= 0 || !usableBytes || usableBytes <= 0) {
    return { level: 'unknown', label: '', requiredBytes, usableBytes };
  }

  // The weights alone do not fit: the load guard will refuse this
  // model, so the card says so before anyone downloads 8 GB to learn it.
  if (sizeBytes > usableBytes) {
    return {
      level: 'too-big',
      label: 'Too big for this phone',
      requiredBytes,
      usableBytes,
    };
  }
  if (requiredBytes <= usableBytes * 0.6) {
    return {
      level: 'comfortable',
      label: 'Fits comfortably',
      requiredBytes,
      usableBytes,
    };
  }
  if (requiredBytes <= usableBytes * 0.9) {
    return {
      level: 'ok',
      label: 'Should fit',
      requiredBytes,
      usableBytes,
    };
  }
  return {
    level: 'tight',
    label: 'Tight fit',
    requiredBytes,
    usableBytes,
  };
}
