/**
 * Device-fit rating (V2 sections 03/06).
 *
 * The words must match the numbers: the load guard refuses a model
 * whose weights alone exceed usable RAM, so "too-big" starts exactly
 * there; unknown inputs stay unknown instead of being guessed.
 */

import { FIT_MEMORY_FACTOR, fitRating } from '../src/llama/fit';

const GB = 1024 * 1024 * 1024;

describe('fitRating', () => {
  it('requires weights + KV + buffers at the documented factor', () => {
    const fit = fitRating(2 * GB, 8 * GB);
    expect(fit.requiredBytes).toBe(2 * GB * FIT_MEMORY_FACTOR);
  });

  it('rates a small model on a roomy device comfortable', () => {
    // 2 GB file -> 3 GB estimate on 8 GB usable (37.5%).
    expect(fitRating(2 * GB, 8 * GB).level).toBe('comfortable');
    expect(fitRating(2 * GB, 8 * GB).label).toBe('Fits comfortably');
  });

  it('rates a mid-range fit "ok"', () => {
    // 4 GB file -> 6 GB estimate on 8 GB usable (75%).
    expect(fitRating(4 * GB, 8 * GB).level).toBe('ok');
  });

  it('rates an estimate inside usable RAM but without headroom "tight"', () => {
    // 5 GB file -> 7.5 GB estimate on 8 GB usable (93.75%), weights fit.
    expect(fitRating(5 * GB, 8 * GB).level).toBe('tight');
  });

  it('rates weights alone over usable RAM "too-big" (the load-guard line)', () => {
    expect(fitRating(9 * GB, 8 * GB).level).toBe('too-big');
    expect(fitRating(9 * GB, 8 * GB).label).toBe('Too big for this phone');
  });

  it('stays unknown when size or device memory is not known', () => {
    expect(fitRating(undefined, 8 * GB).level).toBe('unknown');
    expect(fitRating(2 * GB, undefined).level).toBe('unknown');
    expect(fitRating(0, 8 * GB).level).toBe('unknown');
    expect(fitRating(2 * GB, 0).level).toBe('unknown');
    expect(fitRating(undefined, undefined).label).toBe('');
  });
});
