/**
 * Agent bounds (V2 section 13 / EV-REQ-029.5).
 *
 * A confused small model must not spin the loop forever: tool
 * calls per user turn and wall-clock time are hard-budgeted.
 * Over-budget calls are recorded as errors the model can see
 * (nothing runs), the clock stop is labelled in the transcript,
 * and ordinary exhaustion still ends in a committed answer.
 */

import { DEFAULT_AGENT_LIMITS, runTurn } from '../src/agent/runner';
import { DEFAULT_SETTINGS, type ChatSettings } from '../src/types';

function settings(overrides: Partial<ChatSettings> = {}): ChatSettings {
  return { ...DEFAULT_SETTINGS, agentMode: true, ...overrides };
}

const toolCtx = { sandboxRoot: '/tmp', allowNetwork: false };

function calculatorCalls(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `c${i}`,
    function: { name: 'calculator', arguments: '{"expression":"2+2"}' },
  }));
}

describe('tool-call budget', () => {
  it('runs at most the budgeted calls and records the rest as errors', async () => {
    let completions = 0;
    const ctx = {
      completion: async (params: any) => {
        completions += 1;
        const last = params.messages[params.messages.length - 1];
        if (String(last?.content ?? '').includes('used all available tool calls')) {
          return { content: 'final answer', tokens_predicted: 3 };
        }
        return {
          content: '',
          tool_calls: calculatorCalls(10),
          tokens_predicted: 5,
        };
      },
    };

    const produced = await runTurn({
      ctx,
      history: [],
      userInput: 'keep adding',
      settings: settings(),
      toolCtx,
      limits: { maxTurns: 2, maxToolCalls: 12 },
    });

    const toolMessages = produced.filter(m => m.role === 'tool');
    const executed = toolMessages.filter(m => m.content === '4');
    const refused = toolMessages.filter(m =>
      m.content.includes('tool budget for this turn is exhausted'),
    );
    expect(executed).toHaveLength(12);
    expect(refused.length).toBeGreaterThan(0);
    expect(refused.every(m => m.isError)).toBe(true);
    const last = produced[produced.length - 1];
    expect(last.role).toBe('assistant');
    expect(last.content).toBe('final answer');
    expect(completions).toBe(3); // 2 loop turns + commit
  });
});

describe('time budget', () => {
  it('stops the loop and labels the stop in the transcript', async () => {
    let completions = 0;
    const ctx = {
      completion: async () => {
        completions += 1;
        await new Promise(r => setTimeout(r, 10));
        return {
          content: '',
          tool_calls: calculatorCalls(1),
          tokens_predicted: 5,
        };
      },
    };

    const produced = await runTurn({
      ctx,
      history: [],
      userInput: 'slow work',
      settings: settings(),
      toolCtx,
      limits: { maxTurns: 5, maxToolCalls: 12, maxTurnMs: 1 },
    });

    const last = produced[produced.length - 1];
    expect(last.content).toContain('reached its time budget');
    expect(completions).toBe(1); // no commit completion after a clock stop
  });
});

describe('defaults', () => {
  it('ships sane hard bounds', () => {
    expect(DEFAULT_AGENT_LIMITS.maxTurns).toBe(5);
    expect(DEFAULT_AGENT_LIMITS.maxToolCalls).toBe(12);
    expect(DEFAULT_AGENT_LIMITS.maxTurnMs).toBeGreaterThan(0);
  });
});
