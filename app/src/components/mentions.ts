export type MentionRange = {
  /** Index of the @ character. */
  start: number;
  /** End of the temporary query, exclusive. */
  end: number;
  /** Text after @ up to the cursor. */
  query: string;
};

function isMentionBoundary(character: string | undefined): boolean {
  if (!character) return true;
  return /\s/.test(character) || /[(\[{'"“‘]/.test(character);
}

/**
 * Find an unfinished @model token immediately before the cursor.
 *
 * A mention must begin at the start of the draft, after whitespace, or
 * after an opening punctuation mark. In particular, the @ in an email
 * address is ordinary text. The cursor must be at a token boundary so a
 * selection in the middle of a word never rewrites an unexpected range.
 */
export function findMentionAtCursor(
  text: string,
  cursor: number,
): MentionRange | null {
  const position = Math.max(0, Math.min(cursor, text.length));
  const before = text.slice(0, position);
  const start = before.lastIndexOf('@');
  if (start < 0 || !isMentionBoundary(text[start - 1])) return null;

  // If the cursor is in the middle of a larger non-whitespace token, leave
  // it alone. The user can move to the end of the mention to edit it.
  const next = text[position];
  if (next && !/\s/.test(next)) return null;

  const query = before.slice(start + 1);
  if (/[\s@]/.test(query)) return null;
  return { start, end: position, query };
}

/**
 * Whether a draft still contains an unfinished mention-like token.
 * This is deliberately slightly broader than the popup parser: a space
 * after `@gem` dismisses the popup, but must not turn into an accidental
 * send of the unfinished mention.
 */
export function hasUnfinishedMention(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== '@' || !isMentionBoundary(text[index - 1])) continue;
    // A bare @ is unfinished too. Email addresses fail the boundary check.
    return true;
  }
  return false;
}

/** Remove only the temporary mention range, preserving every other character. */
export function removeMention(
  text: string,
  mention: MentionRange,
): { text: string; cursor: number } | null {
  if (text.slice(mention.start, mention.end) !== `@${mention.query}`) {
    return null;
  }
  return {
    text: text.slice(0, mention.start) + text.slice(mention.end),
    cursor: mention.start,
  };
}
