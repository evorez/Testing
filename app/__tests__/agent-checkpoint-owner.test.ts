import {
  createAgentPlan,
  createCheckpoint,
  parseCheckpoint,
} from '../src/agent/plan';
import { runTurn } from '../src/agent/runner';
import { DEFAULT_SETTINGS } from '../src/types';

function ownedCheckpoint() {
  return createCheckpoint({
    turnId: 'turn-owner',
    conversationId: 'chat-owner',
    agentId: 'agent-a',
    mode: 'agent',
    plan: createAgentPlan('agent', 'Recover safely'),
    status: 'paused',
    recovery: {
      wire: [],
      produced: [],
      turn: 0,
      toolCallsUsed: 0,
      elapsedMs: 0,
      phase: 'completion',
      pendingToolCalls: [],
      nextToolCallIndex: 0,
      streamed: '',
      finalText: '',
    },
  });
}

describe('checkpoint agent ownership', () => {
  it('persists and validates the agent identity', () => {
    const checkpoint = ownedCheckpoint();
    expect(parseCheckpoint(checkpoint)?.agentId).toBe('agent-a');
    expect(
      parseCheckpoint({ ...checkpoint, agentId: 42 }),
    ).toBeNull();
    expect(parseCheckpoint({ ...checkpoint, agentId: null })?.agentId).toBeNull();
  });

  it('refuses an agent-owned checkpoint when identity is omitted', async () => {
    await expect(
      runTurn({
        ctx: { completion: async () => ({ content: 'should not run' }) },
        history: [],
        userInput: '',
        settings: { ...DEFAULT_SETTINGS, agentMode: true },
        toolCtx: { sandboxRoot: '/tmp', allowNetwork: false },
        checkpoint: ownedCheckpoint(),
        resumeConfirmed: true,
      }),
    ).rejects.toThrow('different agent');
  });

  it('refuses an ownership-less checkpoint for an explicitly unbound caller', async () => {
    const legacy = { ...ownedCheckpoint() };
    delete legacy.agentId;
    await expect(
      runTurn({
        ctx: { completion: async () => ({ content: 'should not run' }) },
        history: [],
        userInput: '',
        settings: { ...DEFAULT_SETTINGS, agentMode: true },
        toolCtx: { sandboxRoot: '/tmp', allowNetwork: false },
        agentId: null,
        checkpoint: legacy,
        resumeConfirmed: true,
      }),
    ).rejects.toThrow('different agent');
  });

  it('accepts an explicitly unbound checkpoint only with explicit identity', async () => {
    const unbound = { ...ownedCheckpoint(), agentId: null };
    const completion = jest.fn(async () => ({
      content: 'done',
      tokens_predicted: 1,
    }));
    const produced = await runTurn({
      ctx: { completion },
      history: [],
      userInput: '',
      settings: { ...DEFAULT_SETTINGS, agentMode: true },
      toolCtx: { sandboxRoot: '/tmp', allowNetwork: false },
      agentId: null,
      conversationId: 'chat-owner',
      checkpoint: unbound,
      resumeConfirmed: true,
    });
    expect(completion).toHaveBeenCalledTimes(1);
    expect(produced.at(-1)?.content).toBe('done');
  });

  it('refuses to restore a checkpoint into a different conversation', async () => {
    const completion = jest.fn();
    await expect(
      runTurn({
        ctx: { completion },
        history: [],
        userInput: '',
        settings: { ...DEFAULT_SETTINGS, agentMode: true },
        toolCtx: { sandboxRoot: '/tmp', allowNetwork: false },
        agentId: 'agent-a',
        conversationId: 'chat-other',
        checkpoint: ownedCheckpoint(),
        resumeConfirmed: true,
      }),
    ).rejects.toThrow('different conversation');
    expect(completion).not.toHaveBeenCalled();
  });

  it('refuses to resume a checkpoint under a different agent', async () => {
    await expect(
      runTurn({
        ctx: { completion: async () => ({ content: 'should not run' }) },
        history: [],
        userInput: '',
        settings: { ...DEFAULT_SETTINGS, agentMode: true },
        toolCtx: { sandboxRoot: '/tmp', allowNetwork: false },
        turnId: 'turn-owner',
        conversationId: 'chat-owner',
        agentId: 'agent-b',
        checkpoint: ownedCheckpoint(),
        resumeConfirmed: true,
      }),
    ).rejects.toThrow('different agent');
  });
});
