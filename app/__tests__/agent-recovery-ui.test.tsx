import React from 'react';
import { AgentApprovalSheet } from '../src/components/AgentApprovalSheet';
import { AgentRecoveryPanel } from '../src/components/AgentRecoveryPanel';
import { Composer } from '../src/components/Composer';
import {
  createAgentPlan,
  createCheckpoint,
  type AgentCheckpoint,
} from '../src/agent/plan';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectLabels,
  collectText,
  findByLabel,
  press,
  render,
} from '../test-utils/render';

const plan = createAgentPlan('agent', 'Write a note', ['write_text_file']);
const checkpoint = createCheckpoint({
  turnId: 'turn-ui',
  conversationId: 'chat-ui',
  mode: 'agent',
  plan,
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

function themed(children: React.ReactNode) {
  return (
    <ThemeProvider override="light" material="solid">
      {children}
    </ThemeProvider>
  );
}

describe('agent recovery controls', () => {
  it('requires an explicit approval choice and offers a stop path', async () => {
    const onApprove = jest.fn();
    const onDeny = jest.fn();
    const onStop = jest.fn();
    const { tree } = await render(
      themed(
        <AgentApprovalSheet
          call={{ id: 'call-1', name: 'write_text_file', args: { path: 'note.txt' } }}
          onApprove={onApprove}
          onDeny={onDeny}
          onStop={onStop}
        />,
      ),
    );
    await press(findByLabel(tree.toJSON(), 'Approve tool action')!);
    await press(findByLabel(tree.toJSON(), 'Deny tool action')!);
    await press(findByLabel(tree.toJSON(), 'Stop turn and deny tool action')!);
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onDeny).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('shows plan progress and never offers automatic resume for external effects', async () => {
    const external: AgentCheckpoint = {
      ...checkpoint,
      hasExternalSideEffects: true,
    };
    const { tree } = await render(
      themed(
        <AgentRecoveryPanel
          plan={plan}
          actions={[{ at: 1, kind: 'status', message: 'Requested write' }]}
          checkpoint={external}
          checkpoints={[external]}
          busy={false}
          open
        />,
      ),
    );
    const text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Action log');
    expect(text).toContain('automatic resume disabled');
    expect(collectLabels(tree.toJSON())).not.toContain(
      'Resume safe agent checkpoint',
    );
  });

  it('does not offer automatic resume for an ownership-less legacy checkpoint', async () => {
    const { tree } = await render(
      themed(
        <AgentRecoveryPanel
          plan={plan}
          actions={[]}
          checkpoint={checkpoint}
          checkpoints={[checkpoint]}
          busy={false}
          open
          requireAgentOwnership
          onResume={() => {}}
        />,
      ),
    );
    const resume = findByLabel(
      tree.toJSON(),
      'Resume safe agent checkpoint',
    );
    expect(
      resume?.props.disabled ?? resume?.props.accessibilityState?.disabled,
    ).toBe(true);
    expect(collectText(tree.toJSON()).join(' ')).toContain(
      'owner review required',
    );
  });

  it('keeps plan and pause actions reachable from the composer', async () => {
    const onPressPlan = jest.fn();
    const onPause = jest.fn();
    const { tree } = await render(
      themed(
        <Composer
          value=""
          onChangeText={() => {}}
          onSend={() => {}}
          busy
          placeholder="Ask anything"
          onPressPlan={onPressPlan}
          onPause={onPause}
        />,
      ),
    );
    await press(findByLabel(tree.toJSON(), 'Open agent plan and recovery')!);
    await press(findByLabel(tree.toJSON(), 'Pause agent turn')!);
    expect(onPressPlan).toHaveBeenCalledTimes(1);
    expect(onPause).toHaveBeenCalledTimes(1);
  });
});
