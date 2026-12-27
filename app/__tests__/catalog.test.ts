import { CATALOG, CATALOG_FAMILIES, findModel } from '../src/llama/catalog';
import { estimateRamMb } from '../src/theme';

describe('model catalog', () => {
  it('has unique ids', () => {
    const ids = CATALOG.map(m => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('uses valid HuggingFace repo ids and .gguf files', () => {
    CATALOG.forEach(m => {
      expect(m.repo).toMatch(/^[\w.-]+\/[\w.-]+$/);
      expect(m.file.endsWith('.gguf')).toBe(true);
      expect(m.repo.endsWith('-GGUF')).toBe(true);
    });
  });

  it('covers more than one model family', () => {
    // The catalog is a starting point, not a limit — but it should still
    // show more than one lineage so the app doesn't feel Llama-only.
    expect(CATALOG_FAMILIES.length).toBeGreaterThanOrEqual(4);
    expect(CATALOG_FAMILIES).toContain('Llama');
    expect(CATALOG_FAMILIES).toContain('Qwen3');
  });

  it('includes uncensored builds across at least three families', () => {
    const families = new Set(
      CATALOG.filter(m => m.uncensored).map(m => m.family),
    );
    expect(families.size).toBeGreaterThanOrEqual(3);
  });

  it('keeps uncensored models clearly labelled with a licence', () => {
    const uncensored = CATALOG.filter(m => m.uncensored);
    expect(uncensored.length).toBeGreaterThan(0);
    uncensored.forEach(m => {
      expect(m.notes?.length ?? 0).toBeGreaterThan(20);
      expect(m.license).toBeTruthy();
    });
  });

  it('never leaves a licence blank', () => {
    CATALOG.forEach(m => expect(m.license).toBeTruthy());
  });

  it('includes at least one small model that fits a 4 GB phone', () => {
    const small = CATALOG.filter(m => estimateRamMb(m.sizeBytes) <= 1400);
    expect(small.length).toBeGreaterThan(0);
  });

  it('looks models up by id', () => {
    const first = CATALOG[0];
    expect(findModel(first.id)).toEqual(first);
    expect(findModel('nope/nope@nope.gguf')).toBeUndefined();
  });
});

describe('RAM estimation', () => {
  it('uses the 1.5x rule of thumb', () => {
    expect(estimateRamMb(1024 * 1024 * 1000)).toBe(1500);
  });

  it('returns zero for unknown sizes', () => {
    expect(estimateRamMb(undefined)).toBe(0);
    expect(estimateRamMb(0)).toBe(0);
  });
});
