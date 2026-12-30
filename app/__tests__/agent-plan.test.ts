import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  canResumeCheckpoint,
  canRetryCheckpointStep,
  createAgentPlan,
  createCheckpoint,
  editPlanStep,
  parseCheckpoint,
  planProgress,
  resumeCheckpoint,
  retryCheckpoint,
  markCheckpointInterrupted,
} from '../src/agent/plan';
import {
  loadCheckpoints,
  saveCheckpoint,
} from '../src/store/agentCheckpoints';
import { toolSupportsRetry } from '../src/agent/tools';

const storage = new Map<string, string>();
const mock = AsyncStorage as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  storage.clear();
  mock.getItem.mockImplementation(async (key: string) => storage.get(key) ?? null);
  mock.setItem.mockImplementation(async (key: string, value: string) => {
    storage.set(key, value);
  });
  mock.removeItem.mockImplementation(async (key: string) => {
    storage.delete(key);
  });
});

describe('editable agent plan and checkpoints', () => {
  it('creates a concise plan and keeps edits separate from the action log', () => {
    const plan = createAgentPlan('research', 'Compare two models', ['web_fetch']);
    expect(plan.map(step => step.id)).toEqual([
      'understand',
      'tools',
      'sources',
      'answer',
    ]);
    const edited = editPlanStep(plan, 'understand', {
      title: 'Understand the exact comparison',
      status: 'done',
    });
    expect(edited[0].title).toBe('Understand the exact comparison');
    expect(plan[0].status).toBe('pending');
    expect(planProgress(edited)).toEqual({ completed: 1, total: 4, failed: 0 });
  });

  it('persists and strictly reads a checkpoint', async () => {
    const checkpoint = createCheckpoint({
      turnId: 'turn-1',
      conversationId: 'chat-1',
      mode: 'agent',
      plan: createAgentPlan('agent', 'Calculate'),
    });
    await saveCheckpoint([], checkpoint);
    expect(await loadCheckpoints()).toEqual([checkpoint]);
    expect(parseCheckpoint({ ...checkpoint, version: 2 })).toBeNull();
    expect(parseCheckpoint({ ...checkpoint, plan: [{ bad: true }] })).toBeNull();
  });

  it('merges caller recovery state without overwriting newer persisted state', async () => {
    const older = createCheckpoint(
      {
        turnId: 'turn-merge-b',
        mode: 'agent',
        plan: createAgentPlan('agent', 'Recover'),
        status: 'running',
      },
      1,
    );
    await saveCheckpoint([], older);
    const newer = { ...older, status: 'paused' as const, updatedAt: 2 };
    const other = createCheckpoint(
      {
        turnId: 'turn-merge-a',
        mode: 'agent',
        plan: createAgentPlan('agent', 'Other'),
      },
      3,
    );
    await saveCheckpoint([newer], other);
    const loaded = await loadCheckpoints();
    expect(loaded.find(item => item.turnId === 'turn-merge-b')?.status).toBe(
      'paused',
    );
    expect(loaded.find(item => item.turnId === 'turn-merge-a')).toBeTruthy();

    await saveCheckpoint(
      [{ ...newer, status: 'running', updatedAt: 1 }],
      other,
    );
    expect(
      (await loadCheckpoints()).find(item => item.turnId === 'turn-merge-b')
        ?.status,
    ).toBe('paused');
  });

  it('reports checkpoint write and read failures instead of hiding them', async () => {
    const checkpoint = createCheckpoint({
      turnId: 'turn-storage-error',
      mode: 'agent',
      plan: createAgentPlan('agent', 'Calculate'),
    });
    mock.setItem.mockRejectedValueOnce(new Error('disk full'));
    await expect(saveCheckpoint([], checkpoint)).rejects.toThrow(
      'could not be saved',
    );
    mock.getItem.mockRejectedValueOnce(new Error('read failed'));
    await expect(saveCheckpoint([], checkpoint)).rejects.toThrow('read failed');
  });

  it('allows an explicit safe retry and resume', () => {
    const checkpoint = createCheckpoint({
      turnId: 'turn-2',
      mode: 'agent',
      plan: createAgentPlan('agent', 'Calculate'),
      status: 'paused',
    });
    const retry = retryCheckpoint(checkpoint, 'understand', 10);
    expect(retry?.status).toBe('paused');
    expect(retry?.plan[0].status).toBe('pending');
    expect(retry?.actions.at(-1)?.message).toContain('no external side effect');
    expect(resumeCheckpoint(retry!, 11)?.status).toBe('running');
    expect(canResumeCheckpoint(checkpoint)).toBe(true);
  });

  it('never automatically retries external side effects', () => {
    const checkpoint = createCheckpoint({
      turnId: 'turn-3',
      mode: 'agent',
      plan: createAgentPlan('research', 'Fetch a page'),
      hasExternalSideEffects: true,
      status: 'error',
    });
    expect(canResumeCheckpoint(checkpoint)).toBe(false);
    expect(retryCheckpoint(checkpoint)).toBeNull();
  });

  it('does not resume a live or external-effect checkpoint automatically', () => {
    const running = createCheckpoint({
      turnId: 'turn-live',
      mode: 'agent',
      plan: createAgentPlan('agent', 'Calculate'),
      status: 'running',
    });
    expect(canResumeCheckpoint(running)).toBe(false);
    expect(resumeCheckpoint(running)).toBeNull();
    const interrupted = markCheckpointInterrupted(running, 20);
    expect(interrupted.status).toBe('paused');
    expect(canResumeCheckpoint(interrupted)).toBe(true);
    expect(interrupted.actions.at(-1)?.message).toContain('interrupted');

    const external = createCheckpoint({
      turnId: 'turn-external',
      mode: 'agent',
      plan: createAgentPlan('agent', 'Write'),
      status: 'paused',
      hasExternalSideEffects: true,
    });
    expect(resumeCheckpoint(external)).toBeNull();
  });

  it('rewinds only the current safe tool step for an explicit retry', () => {
    const call = { id: 'call-1', name: 'calculator', args: { expression: '2+2' } };
    const checkpoint = createCheckpoint({
      turnId: 'turn-retry-tool',
      mode: 'agent',
      plan: [
        {
          id: 'tools',
          title: 'Use calculator',
          status: 'error',
          tool: 'calculator',
          toolCallId: 'call-1',
        },
      ],
      status: 'paused',
      completedToolCallIds: ['call-1'],
      recovery: {
        wire: [
          { role: 'user', content: 'calculate' },
          {
            role: 'assistant',
            content: '',
            tool_calls: [
              {
                type: 'function',
                function: { name: 'calculator', arguments: '{"expression":"2+2"}' },
              },
            ],
          },
          { role: 'tool', content: '4', tool_call_id: 'call-1' },
        ],
        produced: [
          {
            id: 'tool-1',
            role: 'tool',
            content: '4',
            toolCallId: 'call-1',
            createdAt: 1,
          },
        ],
        turn: 1,
        toolCallsUsed: 1,
        elapsedMs: 10,
        phase: 'tools',
        pendingToolCalls: [call],
        nextToolCallIndex: 1,
        streamed: '',
        finalText: '',
      },
    });
    expect(canRetryCheckpointStep(checkpoint, 'tools')).toBe(true);
    const retried = retryCheckpoint(checkpoint, 'tools', 30);
    expect(retried?.recovery?.nextToolCallIndex).toBe(0);
    expect(retried?.recovery?.wire.some(message => message.role === 'tool')).toBe(
      false,
    );
    expect(retried?.recovery?.produced).toHaveLength(0);
    expect(retried?.completedToolCallIds).toEqual([]);
    expect(retried?.plan[0].status).toBe('pending');
    expect(
      retryCheckpoint(
        { ...checkpoint, recovery: { ...checkpoint.recovery!, phase: 'completion' } },
        'tools',
      ),
    ).toBeNull();
    expect(retryCheckpoint(checkpoint, 'understand')).toBeNull();
  });

  it('rejects malformed statuses, actions and completion ids', () => {
    const checkpoint = createCheckpoint({
      turnId: 'turn-valid',
      mode: 'agent',
      plan: createAgentPlan('agent', 'Calculate'),
    });
    expect(parseCheckpoint({ ...checkpoint, status: 'unknown' })).toBeNull();
    expect(
      parseCheckpoint({
        ...checkpoint,
        actions: [{ at: 1, kind: 'status', message: 42 }],
      }),
    ).toBeNull();
    expect(
      parseCheckpoint({ ...checkpoint, completedToolCallIds: ['ok', 4] }),
    ).toBeNull();
  });

  it('does not treat a network read as automatically retryable', () => {
    expect(toolSupportsRetry('calculator')).toBe(true);
    expect(toolSupportsRetry('web_fetch')).toBe(false);
    expect(toolSupportsRetry('write_text_file')).toBe(false);
  });
});
