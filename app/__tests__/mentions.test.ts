import {
  findMentionAtCursor,
  hasUnfinishedMention,
  removeMention,
} from '../src/components/mentions';

describe('model mentions', () => {
  it('opens for @ at a valid boundary and filters the temporary query', () => {
    expect(findMentionAtCursor('@', 1)).toEqual({
      start: 0,
      end: 1,
      query: '',
    });
    expect(findMentionAtCursor('hello @gem', 10)).toEqual({
      start: 6,
      end: 10,
      query: 'gem',
    });
    expect(findMentionAtCursor('(@gem', 5)).toMatchObject({ query: 'gem' });
  });

  it('does not trigger inside email addresses or in the middle of a token', () => {
    expect(findMentionAtCursor('person@example.com', 18)).toBeNull();
    expect(findMentionAtCursor('hello @gem next', 8)).toBeNull();
    expect(hasUnfinishedMention('person@example.com')).toBe(false);
  });

  it('removes only the mention and preserves the rest of the draft', () => {
    const mention = findMentionAtCursor('hello @gem how', 10)!;
    expect(removeMention('hello @gem how', mention)).toEqual({
      text: 'hello  how',
      cursor: 6,
    });
    expect(removeMention('changed @gem', mention)).toBeNull();
  });

  it('keeps unfinished mentions from being submitted after a space', () => {
    expect(hasUnfinishedMention('hello @gem ')).toBe(true);
    expect(hasUnfinishedMention('hello @')).toBe(true);
    expect(hasUnfinishedMention('hello world')).toBe(false);
  });
});
