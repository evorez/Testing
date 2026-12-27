import { parseBlocks } from '../src/components/Markdown';

/**
 * The Markdown renderer is what makes the output look like Claude's rather
 * than a wall of raw asterisks, so the block parser needs to be right.
 */
describe('markdown block parsing', () => {
  it('parses paragraphs', () => {
    const blocks = parseBlocks('Hello there.\nSecond line.');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toEqual({
      kind: 'paragraph',
      content: 'Hello there.\nSecond line.',
    });
  });

  it('parses fenced code blocks', () => {
    const blocks = parseBlocks('```python\nprint("hi")\n```');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toEqual({
      kind: 'code',
      language: 'python',
      content: 'print("hi")',
    });
  });

  it('handles an unterminated code fence', () => {
    const blocks = parseBlocks('```\nstill code');
    expect(blocks[0]).toEqual({ kind: 'code', language: undefined, content: 'still code' });
  });

  it('parses headings at several levels', () => {
    const blocks = parseBlocks('# Title\n## Sub\n### Deep');
    expect(blocks.map(b => b.kind)).toEqual(['heading', 'heading', 'heading']);
    expect(blocks[0]).toEqual({ kind: 'heading', level: 1, content: 'Title' });
    expect(blocks[2]).toEqual({ kind: 'heading', level: 3, content: 'Deep' });
  });

  it('parses bullet lists', () => {
    const blocks = parseBlocks('- one\n- two\n* three');
    expect(blocks.every(b => b.kind === 'bullet')).toBe(true);
    expect(blocks.map(b => (b as any).content)).toEqual(['one', 'two', 'three']);
  });

  it('parses ordered lists and keeps the numbering', () => {
    const blocks = parseBlocks('1. first\n2. second');
    expect(blocks.every(b => b.kind === 'ordered')).toBe(true);
    expect((blocks[1] as any).index).toBe(2);
  });

  it('separates paragraphs on blank lines', () => {
    const blocks = parseBlocks('First para.\n\nSecond para.');
    expect(blocks).toHaveLength(2);
  });

  it('parses horizontal rules', () => {
    expect(parseBlocks('---')[0].kind).toBe('rule');
    expect(parseBlocks('***')[0].kind).toBe('rule');
  });

  it('keeps a code fence inside a paragraph context separate', () => {
    const blocks = parseBlocks(
      'Here is code:\n\n```js\nconst a = 1;\n```\n\nAnd more text.',
    );
    expect(blocks.map(b => b.kind)).toEqual([
      'paragraph',
      'code',
      'paragraph',
    ]);
  });

  it('handles empty input', () => {
    expect(parseBlocks('')).toEqual([]);
  });
});
