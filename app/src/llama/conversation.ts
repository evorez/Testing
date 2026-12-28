/**
 * Hands-free conversation mode (V2 section 20 / EV-REQ-036.2).
 *
 * Opt-in only. The loop is: reply completes → read aloud →
 * dictation captures the answer → (local models) send, or
 * (cloud models) leave it in the draft for the preflight review.
 * Any manual stop, send, switch or settings change breaks the
 * loop back to idle. These pure decisions keep the state machine
 * testable without a microphone or a device.
 */

export type ConvoPhase = 'idle' | 'speaking' | 'listening';

export type TurnEndDecision = {
  phase: ConvoPhase;
  speakMessageId?: string;
};

/**
 * After a turn settles: speak the freshest assistant reply when
 * the loop is on and idle and this reply hasn't been spoken yet.
 * Error/stopped replies are never read aloud by the loop.
 */
export function convoAfterTurnEnd(args: {
  enabled: boolean;
  phase: ConvoPhase;
  spokenForId: string | null;
  lastAssistant?: {
    id: string;
    isError?: boolean;
    stopped?: boolean;
    content: string;
  } | null;
}): TurnEndDecision {
  if (!args.enabled || args.phase !== 'idle') return { phase: args.phase };
  const m = args.lastAssistant;
  if (!m || m.isError || m.stopped || !m.content.trim()) {
    return { phase: 'idle' };
  }
  if (args.spokenForId === m.id) return { phase: 'idle' };
  return { phase: 'speaking', speakMessageId: m.id };
}

/** Speech finished: listen next, unless the loop was broken. */
export function convoAfterSpeaking(args: {
  enabled: boolean;
  phase: ConvoPhase;
}): ConvoPhase {
  return args.enabled && args.phase === 'speaking' ? 'listening' : 'idle';
}

/**
 * Dictation ended: send a captured local answer automatically;
 * cloud answers always stop at the reviewable draft/preflight.
 */
export function convoAfterDictation(args: {
  enabled: boolean;
  phase: ConvoPhase;
  hasText: boolean;
  isCloud: boolean;
}): 'send' | 'draft' | 'idle' {
  if (!args.enabled || args.phase !== 'listening') return 'idle';
  if (!args.hasText) return 'idle';
  return args.isCloud ? 'draft' : 'send';
}
