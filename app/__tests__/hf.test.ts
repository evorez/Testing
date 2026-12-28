import { titleFromMessage } from '../src/store/conversations';
import {
  findMmprojFile,
  isUncensoredRepo,
  licenseOf,
  pickPhoneFriendlyFiles,
  type HfFile,
} from '../src/llama/hf';

describe('conversation titles', () => {
  it('uses the first line of the message', () => {
    expect(titleFromMessage('How do I center a div?')).toBe(
      'How do I center a div?',
    );
  });

  it('collapses whitespace', () => {
    expect(titleFromMessage('a\n\nb   c')).toBe('a b c');
  });

  it('truncates long messages', () => {
    const title = titleFromMessage('x'.repeat(100));
    expect(title.length).toBeLessThanOrEqual(43);
    expect(title.endsWith('…')).toBe(true);
  });

  it('handles an empty message', () => {
    expect(titleFromMessage('   ')).toBe('New chat');
  });
});

describe('huggingface helpers', () => {
  const files: HfFile[] = [
    { type: 'file', path: 'model-f16.gguf', size: 6_000_000_000 },
    { type: 'file', path: 'model-Q8_0.gguf', size: 3_200_000_000 },
    { type: 'file', path: 'model-Q4_K_M.gguf', size: 2_000_000_000 },
    { type: 'file', path: 'model-Q2_K.gguf', size: 900_000_000 },
    { type: 'file', path: 'mmproj-F16.gguf', size: 400_000_000 },
    { type: 'file', path: 'README.md', size: 1_000 },
  ];

  it('picks phone-friendly quants and skips the huge ones', () => {
    const picked = pickPhoneFriendlyFiles(files);
    const names = picked.map(f => f.path);

    expect(names).toContain('model-Q4_K_M.gguf');
    expect(names).not.toContain('model-f16.gguf');
    expect(names).not.toContain('model-Q8_0.gguf');
    expect(names).not.toContain('mmproj-F16.gguf');
    expect(names).not.toContain('README.md');
  });

  it('sorts the recommended quants smallest first', () => {
    const picked = pickPhoneFriendlyFiles(files);
    const sizes = picked.map(f => f.size);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
  });

  it('finds the multimodal projector separately', () => {
    expect(findMmprojFile(files)?.path).toBe('mmproj-F16.gguf');
    expect(findMmprojFile([])).toBeUndefined();
  });

  it('detects uncensored repositories from their tags', () => {
    expect(
      isUncensoredRepo({
        id: 'a/b',
        downloads: 0,
        likes: 0,
        tags: ['gguf', 'abliterated', 'uncensored'],
      }),
    ).toBe(true);

    expect(
      isUncensoredRepo({
        id: 'a/b',
        downloads: 0,
        likes: 0,
        tags: ['gguf', 'text-generation'],
      }),
    ).toBe(false);
  });

  it('reads the licence tag', () => {
    expect(
      licenseOf({
        id: 'a/b',
        downloads: 0,
        likes: 0,
        tags: ['gguf', 'license:apache-2.0'],
      }),
    ).toBe('apache-2.0');
    expect(
      licenseOf({ id: 'a/b', downloads: 0, likes: 0, tags: ['gguf'] }),
    ).toBeUndefined();
  });
});
