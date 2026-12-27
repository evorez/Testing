/**
 * The catalogue the Models section builds.
 *
 * The section used to be two things: a frozen list of builds we shipped
 * with, and a Discover tab that showed nothing until you typed. Now the
 * Hub's most-liked GGUF repositories *are* the list, and the curated
 * builds are folded into it.
 *
 * These are the rules that fold has to obey:
 *
 *   - a curated build keeps its notes, its parameter labels and the exact
 *     file that was verified against the Hub;
 *   - it gains the popularity the Hub reports for its repository;
 *   - a repository the catalogue does not mention is added as it came.
 */
import {
  discoveryToEntry,
  familyForRepo,
  mergeCatalog,
  nameForRepo,
  quantForFile,
  type Discovery,
} from '../src/llama/discovery';
import { CATALOG } from '../src/llama/catalog';

const CURATED_REPO = CATALOG[0].repo;

function discovery(overrides: Partial<Discovery> = {}): Discovery {
  return {
    repo: 'someone/Some-Model-GGUF',
    likes: 10,
    downloads: 100,
    license: 'apache-2.0',
    uncensored: false,
    file: 'Some-Model-Q4_K_M.gguf',
    sizeBytes: 1024,
    ...overrides,
  };
}

describe('the model catalogue', () => {
  it('names a repository the way the curated list does', () => {
    expect(nameForRepo('bartowski/Llama-3.2-3B-Instruct-GGUF')).toBe(
      'Llama 3.2 3B Instruct',
    );
    expect(nameForRepo('mradermacher/Qwen3-1.7B-abliterated-GGUF')).toBe(
      'Qwen3 1.7B abliterated',
    );
  });

  it('reads the quantisation off the file name', () => {
    expect(quantForFile('model-Q4_K_M.gguf')).toBe('Q4_K_M');
    expect(quantForFile('model.iq4_xs.gguf')).toBe('IQ4_XS');
    expect(quantForFile('model.gguf')).toBe('GGUF');
  });

  it('reads the family off the repository name', () => {
    expect(familyForRepo('bartowski/Llama-3.2-3B-Instruct-GGUF')).toBe('Llama');
    expect(familyForRepo('unsloth/gemma-4-E2B-it-GGUF')).toBe('Gemma');
    expect(familyForRepo('someone/whatever-GGUF')).toBe('Custom');
  });

  it('turns a discovery into a model the app can use', () => {
    const entry = discoveryToEntry(discovery({ likes: 512 }));

    expect(entry.repo).toBe('someone/Some-Model-GGUF');
    expect(entry.file).toBe('Some-Model-Q4_K_M.gguf');
    expect(entry.id).toBe('someone/Some-Model-GGUF@Some-Model-Q4_K_M.gguf');
    expect(entry.quant).toBe('Q4_K_M');
    expect(entry.likes).toBe(512);
    expect(entry.sizeBytes).toBe(1024);
  });

  it('keeps the curated builds and adds the discoveries', () => {
    const merged = mergeCatalog([discovery()]);

    // Every curated build is still there...
    for (const model of CATALOG) {
      expect(merged.some(m => m.id === model.id)).toBe(true);
    }
    // ...and so is the new one.
    expect(merged.some(m => m.repo === 'someone/Some-Model-GGUF')).toBe(true);
  });

  it('gives a curated build the popularity of its repository', () => {
    const merged = mergeCatalog([
      discovery({
        repo: CURATED_REPO,
        likes: 777,
        file: 'something-else.gguf',
      }),
    ]);

    const curated = merged.find(m => m.repo === CURATED_REPO);
    expect(curated?.likes).toBe(777);
    // The curated file is the one that was verified, so it stays.
    expect(curated?.file).toBe(
      CATALOG.find(m => m.repo === CURATED_REPO)?.file,
    );
    // And it is not listed twice.
    expect(merged.filter(m => m.repo === CURATED_REPO).length).toBe(1);
  });

  it('puts the real byte size on a curated build', () => {
    const sizes = { [CATALOG[0].id]: 999 };
    const merged = mergeCatalog([], sizes);

    expect(merged.find(m => m.id === CATALOG[0].id)?.sizeBytes).toBe(999);
  });

  it('does not modify the curated catalogue', () => {
    const before = JSON.stringify(CATALOG);
    mergeCatalog([discovery()]);
    expect(JSON.stringify(CATALOG)).toBe(before);
  });
});
