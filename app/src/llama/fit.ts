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
