import { runTurn } from '../src/agent/runner';
import { DEFAULT_SETTINGS } from '../src/types';
import {
  canRestoreCheckpoint,
  createCheckpoint,
  resumeCheckpoint,
  type AgentCheckpoint,
} from '../src/agent/plan';

const RNFS = require('@dr.pogodin/react-native-fs');

const settings = { ...DEFAULT_SETTINGS, chatMode: 'agent' as const };
const toolCtx = { sandboxRoot: '/tmp', allowNetwork: false };

function toolCompletion(name: string, args: Record<string, unknown>) {
  return {
    content: '',
    tool_calls: [
      {
        id: 'call-1',
        function: { name, arguments: JSON.stringify(args) },
      },
    ],
    tokens_predicted: 2,
  };
}

describe('runner recovery and approval integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    RNFS.exists.mockResolvedValue(false);
    RNFS.writeFile.mockResolvedValue(undefined);
  });

  it('pauses cooperatively without starting another completion', async () => {
    const completion = jest.fn();
    const paused: AgentCheckpoint[] = [];
    const produced = await runTurn({
      ctx: { completion },
      history: [],
      userInput: 'pause this turn',
      settings,
      toolCtx,
      control: { signal: { pauseRequested: true } },
      events: { onPaused: checkpoint => paused.push(checkpoint) },
    });

    expect(produced).toEqual([]);
    expect(completion).not.toHaveBeenCalled();
    expect(paused).toHaveLength(1);
    expect(paused[0].status).toBe('paused');
  });

  it('keeps a failed completion as a labelled generation error', async () => {
    const produced = await runTurn({
      ctx: {
        completion: async () => {
          throw new Error('native unavailable');
        },
      },
      history: [],
      userInput: 'hello',
      settings,
      toolCtx,
    });
    expect(produced).toHaveLength(1);
    expect(produced[0]).toMatchObject({
      role: 'assistant',
      content: 'Generation failed: native unavailable',
      isError: true,
    });
  });

  it('falls back to streamed text when the bounded final completion fails', async () => {
    const produced = await runTurn({
      ctx: {
        completion: async (_params: unknown, onToken?: (token: unknown) => void) => {
          onToken?.({ token: 'partial answer' });
          throw new Error('final native failure');
        },
      },
      history: [],
      userInput: 'finish',
      settings,
      toolCtx,
      limits: { maxTurns: 0 },
    });
    expect(produced.at(-1)?.content).toBe('partial answer');
  });

  it('denies a file write without executing it', async () => {
    let calls = 0;
    const checkpoints: AgentCheckpoint[] = [];
    const produced = await runTurn({
      ctx: {
        completion: async () => {
          calls += 1;
          return calls === 1
            ? toolCompletion('write_text_file', {
                path: 'note.txt',
                content: 'must not be written',
              })
            : { content: 'done', tokens_predicted: 1 };
        },
      },
      history: [],
      userInput: 'write a note',
      settings,
      toolCtx,
      events: {
        onApprovalRequest: async () => false,
        onCheckpoint: checkpoint => checkpoints.push(checkpoint),
      },
    });

    const toolMessage = produced.find(message => message.role === 'tool');
    expect(toolMessage?.content).toContain('approval is required');
    expect(RNFS.writeFile).not.toHaveBeenCalled();
    expect(checkpoints.at(-1)?.hasExternalSideEffects).toBe(false);
  });

  it('runs a file write only after explicit approval', async () => {
    let calls = 0;
    const checkpoints: AgentCheckpoint[] = [];
    const produced = await runTurn({
      ctx: {
        completion: async () => {
          calls += 1;
          return calls === 1
            ? toolCompletion('write_text_file', {
                path: 'note.txt',
                content: 'approved text',
              })
            : { content: 'done', tokens_predicted: 1 };
        },
      },
      history: [],
      userInput: 'write a note',
      settings,
      toolCtx,
      events: {
        onApprovalRequest: async () => true,
        onCheckpoint: checkpoint => checkpoints.push(checkpoint),
      },
    });

    expect(RNFS.writeFile).toHaveBeenCalledTimes(1);
    expect(produced.find(message => message.role === 'tool')?.isError).toBeFalsy();
    expect(checkpoints.some(checkpoint => checkpoint.hasExternalSideEffects)).toBe(
      true,
    );
  });

  it('does not execute an approval that resolves after Pause', async () => {
    let calls = 0;
    let approvalStarted!: () => void;
    const started = new Promise<void>(resolve => {
      approvalStarted = resolve;
    });
    let resolveApproval!: (value: boolean) => void;
    const approval = new Promise<boolean>(resolve => {
      resolveApproval = resolve;
    });
    const signal = { aborted: false, pauseRequested: false };
    const paused: AgentCheckpoint[] = [];
    const run = runTurn({
      ctx: {
        completion: async () => {
          calls += 1;
          return toolCompletion('write_text_file', {
            path: 'note.txt',
            content: 'must not be written',
          });
        },
      },
      history: [],
      userInput: 'write a note',
      settings,
      toolCtx,
      control: { signal },
      events: {
        onApprovalRequest: () => {
          approvalStarted();
          return approval;
        },
        onPaused: checkpoint => paused.push(checkpoint),
      },
    });
    await started;
    signal.pauseRequested = true;
    resolveApproval(false);
    const produced = await run;
    expect(produced.some(message => message.role === 'tool')).toBe(false);
    expect(produced[0]?.toolCalls?.[0]?.name).toBe('write_text_file');
    expect(paused.at(-1)?.status).toBe('paused');
    expect(RNFS.writeFile).not.toHaveBeenCalled();
    expect(calls).toBe(1);
  });

  it('restores a safe paused turn without repeating its completed tool', async () => {
    const signal = { aborted: false, pauseRequested: false };
    const paused: AgentCheckpoint[] = [];
    const firstCompletion = jest.fn(async () =>
      toolCompletion('calculator', { expression: '2+2' }),
    );
    const firstProduced = await runTurn({
      ctx: { completion: firstCompletion, stopCompletion: jest.fn() },
      history: [],
      userInput: 'calculate',
      settings,
      toolCtx,
      control: { signal },
      events: {
        onToolEnd: () => {
          signal.pauseRequested = true;
        },
        onPaused: checkpoint => paused.push(checkpoint),
      },
    });
    expect(firstProduced.find(message => message.role === 'tool')?.content).toBe(
      '4',
    );
    expect(paused).toHaveLength(1);
    const checkpoint = paused[0];
    expect(canRestoreCheckpoint(checkpoint)).toBe(true);

    const confirmed = resumeCheckpoint(checkpoint)!;
    expect(confirmed.status).toBe('running');
    const resumedCompletion = jest.fn(async (_params: any) => ({
      content: 'resumed answer',
      tokens_predicted: 1,
    }));
    const resumed = await runTurn({
      ctx: { completion: resumedCompletion },
      history: [],
      userInput: 'calculate',
      settings,
      toolCtx,
      checkpoint: confirmed,
      resumeConfirmed: true,
      turnId: checkpoint.turnId,
    });
    expect(resumedCompletion).toHaveBeenCalledTimes(1);
    const params = resumedCompletion.mock.calls[0][0];
    expect(params.messages.filter((message: any) => message.role === 'tool')).toHaveLength(1);
    expect(params.messages.filter((message: any) => message.role === 'user')).toHaveLength(1);
    expect(resumed.at(-1)?.content).toBe('resumed answer');
    expect(firstCompletion).toHaveBeenCalledTimes(1);
  });

  it('refuses to restore an external-effect checkpoint', async () => {
    const signal = { aborted: false, pauseRequested: false };
    const paused: AgentCheckpoint[] = [];
    await runTurn({
      ctx: {
        completion: async () =>
          toolCompletion('write_text_file', {
            path: 'note.txt',
            content: 'approved text',
          }),
        stopCompletion: jest.fn(),
      },
      history: [],
      userInput: 'write a note',
      settings,
      toolCtx,
      control: { signal },
      events: {
        onApprovalRequest: async () => true,
        onToolEnd: () => {
          signal.pauseRequested = true;
        },
        onPaused: checkpoint => paused.push(checkpoint),
      },
    });
    expect(paused[0]?.hasExternalSideEffects).toBe(true);
    expect(canRestoreCheckpoint(paused[0])).toBe(false);
    const completion = jest.fn();
    await expect(
      runTurn({
        ctx: { completion },
        history: [],
        userInput: 'write a note',
        settings,
        toolCtx,
        checkpoint: paused[0],
      }),
    ).rejects.toThrow('cannot be resumed automatically');
    expect(completion).not.toHaveBeenCalled();
    expect(RNFS.writeFile).toHaveBeenCalledTimes(1);
  });

  it('rejects a metadata-only checkpoint instead of replaying its prompt', async () => {
    const checkpoint = createCheckpoint({
      turnId: 'metadata-only',
      mode: 'agent',
      plan: [{ id: 'answer', title: 'Answer', status: 'pending' }],
      status: 'paused',
    });
    const completion = jest.fn();
    await expect(
      runTurn({
        ctx: { completion },
        history: [],
        userInput: 'do not replay me',
        settings,
        toolCtx,
        checkpoint,
      }),
    ).rejects.toThrow('no restorable execution state');
    expect(completion).not.toHaveBeenCalled();
  });
});
