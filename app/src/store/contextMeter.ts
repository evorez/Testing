/**
 * Context meter (V2 section 18 / EV-REQ-034.5).
 *
 * Estimates are in characters, labelled as estimates — this
 * build does not tokenize locally, so inventing token counts
 * would be false precision. Segments reflect what a turn's
 * system prompt actually carries: instructions (+ active agent
 * block + memory block) and the active conversation's history.
 * Per-question retrieval is variable by design and is reported
 * when it happens (preflight / transcript), not guessed here.
 */

export type ContextSegment = {
  label: string;
  chars: number;
};

export type ContextMeter = {
  segments: ContextSegment[];
  totalChars: number;
  /** Share of the configured context window, when known. */
  contextSize: number;
  usedPercent: number | null;
};

export function buildContextMeter(input: {
  systemPromptChars: number;
  historyChars: number;
  contextSize: number;
}): ContextMeter {
  const segments: ContextSegment[] = [
    { label: 'Instructions (system + agent + memory)', chars: input.systemPromptChars },
    { label: 'This chat\u2019s history', chars: input.historyChars },
  ].filter(s => s.chars > 0);
  const totalChars = segments.reduce((a, s) => a + s.chars, 0);
  // Rough chars-per-token for a percentage only; labelled estimate.
  const estimatedTokens = totalChars / 4;
  const usedPercent =
    input.contextSize > 0
      ? Math.min(100, Math.round((estimatedTokens / input.contextSize) * 100))
      : null;
  return { segments, totalChars, contextSize: input.contextSize, usedPercent };
}
