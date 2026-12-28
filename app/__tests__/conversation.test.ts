/**
 * Hands-free conversation loop decisions (V2 section 20 /
 * EV-REQ-036.2). The loop: reply → read aloud → dictate → send
 * (local) or draft (cloud). Every manual break returns to idle.
 */

import {
  convoAfterDictation,
  convoAfterSpeaking,
  convoAfterTurnEnd,
} from '../src/llama/conversation';

const reply = { id: 'a1', content: 'An answer.' };

describe('convoAfterTurnEnd', () => {
  it('speaks a fresh reply when enabled and idle', () => {
    expect(
      convoAfterTurnEnd({
        enabled: true,
        phase: 'idle',
        spokenForId: null,
        lastAssistant: reply,
      }),
    ).toEqual({ phase: 'speaking', speakMessageId: 'a1' });
  });

  it('never speaks twice, errors, stopped or empty replies', () => {
    const base = { enabled: true, phase: 'idle' as const };
    expect(
      convoAfterTurnEnd({ ...base, spokenForId: 'a1', lastAssistant: reply })
        .speakMessageId,
    ).toBeUndefined();
    expect(
      convoAfterTurnEnd({
        ...base,
        spokenForId: null,
        lastAssistant: { ...reply, isError: true },
      }).speakMessageId,
    ).toBeUndefined();
    expect(
      convoAfterTurnEnd({
        ...base,
        spokenForId: null,
        lastAssistant: { ...reply, stopped: true },
      }).speakMessageId,
    ).toBeUndefined();
    expect(
      convoAfterTurnEnd({
        ...base,
        spokenForId: null,
        lastAssistant: { id: 'a2', content: '   ' },
      }).speakMessageId,
    ).toBeUndefined();
    expect(
      convoAfterTurnEnd({ ...base, spokenForId: null, lastAssistant: null })
        .speakMessageId,
    ).toBeUndefined();
  });

  it('stays idle when disabled or mid-loop', () => {
    expect(
      convoAfterTurnEnd({
        enabled: false,
        phase: 'idle',
        spokenForId: null,
        lastAssistant: reply,
      }).speakMessageId,
    ).toBeUndefined();
    expect(
      convoAfterTurnEnd({
        enabled: true,
        phase: 'listening',
        spokenForId: null,
        lastAssistant: reply,
      }),
    ).toEqual({ phase: 'listening' });
  });
});

describe('convoAfterSpeaking', () => {
  it('listens next only from the speaking leg with the loop on', () => {
    expect(convoAfterSpeaking({ enabled: true, phase: 'speaking' })).toBe(
      'listening',
    );
    expect(convoAfterSpeaking({ enabled: false, phase: 'speaking' })).toBe(
      'idle',
    );
    expect(convoAfterSpeaking({ enabled: true, phase: 'idle' })).toBe('idle');
    expect(
      convoAfterSpeaking({ enabled: true, phase: 'listening' }),
    ).toBe('idle');
  });
});

describe('convoAfterDictation', () => {
  it('sends captured local answers, drafts cloud ones', () => {
    expect(
      convoAfterDictation({
        enabled: true,
        phase: 'listening',
        hasText: true,
        isCloud: false,
      }),
    ).toBe('send');
    expect(
      convoAfterDictation({
        enabled: true,
        phase: 'listening',
        hasText: true,
        isCloud: true,
      }),
    ).toBe('draft');
  });

  it('never sends without text, loop, or the listening leg', () => {
    const base = { enabled: true, phase: 'listening' as const, isCloud: false };
    expect(convoAfterDictation({ ...base, hasText: false })).toBe('idle');
    expect(
      convoAfterDictation({ ...base, enabled: false, hasText: true }),
    ).toBe('idle');
    expect(
      convoAfterDictation({
        enabled: true,
        phase: 'speaking',
        hasText: true,
        isCloud: false,
      }),
    ).toBe('idle');
  });
});
