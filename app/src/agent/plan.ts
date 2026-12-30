import type { ChatMessage, ToolCall } from '../types';
import type { ChatMode } from './modes';
import { isChatMode } from './modes';

export type AgentWireMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    type: 'function';
    function: { name: string; arguments: string };
  }>;
};

export type AgentRecoveryState = {
  wire: AgentWireMessage[];
  produced: ChatMessage[];
  turn: number;
  toolCallsUsed: number;
  /** Active execution time; paused time is not charged to the budget. */
  elapsedMs: number;
  phase: 'completion' | 'tools' | 'final';
  pendingToolCalls: ToolCall[];
  nextToolCallIndex: number;
  streamed: string;
  finalText: string;
};

export type PlanStepStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped';

export type AgentPlanStep = {
  id: string;
  title: string;
  status: PlanStepStatus;
  tool?: string;
  /** Stable call id used to retry only the current tool step. */
  toolCallId?: string;
  output?: string;
  sourceUrl?: string;
  error?: string;
};

export type AgentAction = {
  at: number;
  kind: 'plan' | 'tool-start' | 'tool-end' | 'status';
  stepId?: string;
  tool?: string;
  message: string;
  isError?: boolean;
};

export type AgentCheckpoint = {
  version: 1;
  turnId: string;
  conversationId?: string;
  /** Agent ownership captured with the execution state. */
  agentId?: string | null;
  mode: ChatMode;
  plan: AgentPlanStep[];
  actions: AgentAction[];
  status: 'running' | 'paused' | 'done' | 'error';
  /** External side effects must never be replayed from a checkpoint. */
  hasExternalSideEffects: boolean;
  completedToolCallIds: string[];
  /** Present in new checkpoints; older metadata-only records are review-only. */
  recovery?: AgentRecoveryState;
  updatedAt: number;
};

export function createAgentPlan(
  mode: ChatMode,
  input: string,
  requestedTools: string[] = [],
): AgentPlanStep[] {
  const clean = input.replace(/\s+/g, ' ').trim().slice(0, 240) || 'Answer the request';
  const steps: AgentPlanStep[] = [
    { id: 'understand', title: `Understand: ${clean}`, status: 'pending' },
  ];
  if (requestedTools.length) {
    steps.push({
      id: 'tools',
      title: `Use requested tools: ${requestedTools.join(', ')}`,
      status: 'pending',
      tool: requestedTools[0],
    });
  }
  if (mode === 'research') {
    steps.push({ id: 'sources', title: 'Verify and cite sources', status: 'pending' });
  }
  steps.push({ id: 'answer', title: 'Give a bounded answer', status: 'pending' });
  return steps;
}

export function updatePlanStep(
  plan: AgentPlanStep[],
  id: string,
  patch: Partial<Omit<AgentPlanStep, 'id'>>,
): AgentPlanStep[] {
  return plan.map(step => (step.id === id ? { ...step, ...patch } : step));
}

export function appendAction(
  actions: AgentAction[],
  action: Omit<AgentAction, 'at'>,
  now = Date.now(),
): AgentAction[] {
  return [...actions, { ...action, at: now }].slice(-100);
}

export function createCheckpoint(
  input: {
    turnId: string;
    conversationId?: string;
    agentId?: string | null;
    mode: ChatMode;
    plan: AgentPlanStep[];
    actions?: AgentAction[];
    status?: AgentCheckpoint['status'];
    hasExternalSideEffects?: boolean;
    completedToolCallIds?: string[];
    recovery?: AgentRecoveryState;
  },
  now = Date.now(),
): AgentCheckpoint {
  return {
    version: 1,
    turnId: input.turnId,
    ...(input.conversationId ? { conversationId: input.conversationId } : {}),
    ...(input.agentId !== undefined ? { agentId: input.agentId } : {}),
    mode: input.mode,
    plan: input.plan,
    actions: input.actions ?? [],
    status: input.status ?? 'running',
    hasExternalSideEffects: input.hasExternalSideEffects === true,
    completedToolCallIds: input.completedToolCallIds ?? [],
    ...(input.recovery ? { recovery: input.recovery } : {}),
    updatedAt: now,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function validRecovery(value: unknown): value is AgentRecoveryState {
  if (!isRecord(value)) return false;
  if (
    !Array.isArray(value.wire) ||
    value.wire.length > 500 ||
    !Array.isArray(value.produced) ||
    value.produced.length > 500 ||
    !Array.isArray(value.pendingToolCalls) ||
    value.pendingToolCalls.length > 50 ||
    !['completion', 'tools', 'final'].includes(value.phase as string) ||
    !Number.isFinite(value.turn) ||
    Number(value.turn) < 0 ||
    !Number.isFinite(value.toolCallsUsed) ||
    Number(value.toolCallsUsed) < 0 ||
    !Number.isFinite(value.elapsedMs) ||
    Number(value.elapsedMs) < 0 ||
    !Number.isInteger(value.nextToolCallIndex) ||
    Number(value.nextToolCallIndex) < 0 ||
    Number(value.nextToolCallIndex) > value.pendingToolCalls.length ||
    typeof value.streamed !== 'string' ||
    typeof value.finalText !== 'string'
  ) {
    return false;
  }
  const wireValid = value.wire.every(message =>
    isRecord(message) &&
    ['system', 'user', 'assistant', 'tool'].includes(message.role as string) &&
    typeof message.content === 'string' &&
    validOptionalString(message.tool_call_id) &&
    (message.tool_calls === undefined ||
      (Array.isArray(message.tool_calls) &&
        message.tool_calls.every(call =>
          isRecord(call) &&
          call.type === 'function' &&
          isRecord(call.function) &&
          typeof call.function.name === 'string' &&
          typeof call.function.arguments === 'string',
        ))),
  );
  if (!wireValid) return false;
  const producedValid = value.produced.every(message =>
    isRecord(message) &&
    typeof message.id === 'string' &&
    ['system', 'user', 'assistant', 'tool'].includes(message.role as string) &&
    typeof message.content === 'string' &&
    typeof message.createdAt === 'number' &&
    Number.isFinite(message.createdAt),
  );
  if (!producedValid) return false;
  return value.pendingToolCalls.every(call =>
    isRecord(call) &&
    typeof call.id === 'string' &&
    !!call.id &&
    typeof call.name === 'string' &&
    !!call.name &&
    isRecord(call.args),
  );
}

/** Strict reader for persisted checkpoints. No partial record is trusted. */
export function parseCheckpoint(value: unknown): AgentCheckpoint | null {
  if (!isRecord(value)) return null;
  const candidate = value as unknown as Partial<AgentCheckpoint>;
  if (
    candidate.version !== 1 ||
    typeof candidate.turnId !== 'string' ||
    !candidate.turnId ||
    (candidate.conversationId !== undefined &&
      (typeof candidate.conversationId !== 'string' ||
        !candidate.conversationId.trim())) ||
    (candidate.agentId !== undefined &&
      candidate.agentId !== null &&
      (typeof candidate.agentId !== 'string' ||
        !candidate.agentId.trim())) ||
    !isChatMode(candidate.mode) ||
    !['running', 'paused', 'done', 'error'].includes(candidate.status as string) ||
    !Array.isArray(candidate.plan) ||
    candidate.plan.length > 32 ||
    !Array.isArray(candidate.actions) ||
    candidate.actions.length > 100 ||
    typeof candidate.hasExternalSideEffects !== 'boolean' ||
    !Array.isArray(candidate.completedToolCallIds) ||
    candidate.completedToolCallIds.some(id => typeof id !== 'string' || !id) ||
    typeof candidate.updatedAt !== 'number' ||
    !Number.isFinite(candidate.updatedAt) ||
    (candidate.recovery !== undefined && !validRecovery(candidate.recovery))
  ) {
    return null;
  }
  const planValid = candidate.plan.every(
    step =>
      isRecord(step) &&
      typeof step.id === 'string' &&
      !!step.id &&
      typeof step.title === 'string' &&
      ['pending', 'running', 'done', 'error', 'skipped'].includes(
        step.status as string,
      ) &&
      validOptionalString(step.tool) &&
      validOptionalString(step.toolCallId) &&
      validOptionalString(step.output) &&
      validOptionalString(step.sourceUrl) &&
      validOptionalString(step.error),
  );
  if (!planValid) return null;
  const actionsValid = candidate.actions.every(
    action =>
      isRecord(action) &&
      typeof action.at === 'number' &&
      Number.isFinite(action.at) &&
      ['plan', 'tool-start', 'tool-end', 'status'].includes(
        action.kind as string,
      ) &&
      typeof action.message === 'string' &&
      validOptionalString(action.stepId) &&
      validOptionalString(action.tool) &&
      (action.isError === undefined || typeof action.isError === 'boolean'),
  );
  if (!actionsValid) return null;
  return candidate as AgentCheckpoint;
}

/**
 * Recovery is read-only until the owner explicitly chooses Retry. A
 * checkpoint containing external effects is never automatically replayed.
 * A running record may belong to a live turn; it must first be marked
 * interrupted by the owner/application after the old run has stopped.
 */
export function canResumeCheckpoint(checkpoint: AgentCheckpoint | null): boolean {
  return (
    !!checkpoint &&
    !checkpoint.hasExternalSideEffects &&
    (checkpoint.status === 'paused' || checkpoint.status === 'error')
  );
}

/** Metadata-only legacy records can be reviewed, but cannot be replayed. */
export function canRestoreCheckpoint(checkpoint: AgentCheckpoint | null): boolean {
  return canResumeCheckpoint(checkpoint) && !!checkpoint?.recovery;
}

/** Mark a crash/interruption record for review without executing it. */
export function markCheckpointInterrupted(
  checkpoint: AgentCheckpoint,
  now = Date.now(),
): AgentCheckpoint {
  if (checkpoint.status !== 'running') return checkpoint;
  return {
    ...checkpoint,
    status: 'paused',
    actions: appendAction(
      checkpoint.actions,
      {
        kind: 'status',
        message:
          'The previous run was interrupted. Review the checkpoint before resuming.',
      },
      now,
    ),
    updatedAt: now,
  };
}

/** Edit only the plan text/status; never rewrite the action history. */
export function editPlanStep(
  plan: AgentPlanStep[],
  id: string,
  patch: Partial<Pick<AgentPlanStep, 'title' | 'status' | 'output' | 'error'>>,
): AgentPlanStep[] {
  return plan.map(step => (step.id === id ? { ...step, ...patch } : step));
}

export function planProgress(plan: AgentPlanStep[]): {
  completed: number;
  total: number;
  failed: number;
} {
  return {
    completed: plan.filter(step => step.status === 'done').length,
    total: plan.length,
    failed: plan.filter(step => step.status === 'error').length,
  };
}

/**
 * Prepare an explicit retry after a pause/failure. This is a user action,
 * not recovery automation. External-side-effect checkpoints are refused:
 * repeating them could perform a second write, request or paid action.
 */
export function canRetryCheckpointStep(
  checkpoint: AgentCheckpoint,
  stepId: string,
): boolean {
  if (!canResumeCheckpoint(checkpoint) || !checkpoint.recovery) return false;
  return (
    checkpoint.recovery.phase === 'tools' &&
    (stepId === 'tools' || stepId === 'sources')
  );
}

export function retryCheckpoint(
  checkpoint: AgentCheckpoint,
  stepId?: string,
  now = Date.now(),
): AgentCheckpoint | null {
  if (!canResumeCheckpoint(checkpoint)) return null;
  let recovery = checkpoint.recovery;
  let completedToolCallIds = checkpoint.completedToolCallIds;
  if (recovery) {
    if (
      !stepId ||
      !canRetryCheckpointStep(checkpoint, stepId) ||
      recovery.phase !== 'tools'
    ) {
      return null;
    }
    const calls = recovery.pendingToolCalls;
    const next = recovery.nextToolCallIndex;
    const step = checkpoint.plan.find(item => item.id === stepId);
    let index = step?.toolCallId
      ? calls.findIndex(call => call.id === step.toolCallId)
      : -1;
    if (index < 0) index = next > 0 ? next - 1 : next;
    // Never reorder a retry ahead of calls that have already run.
    if (index < 0 || index >= calls.length || index < next - 1) return null;
    if (stepId === 'sources' && calls[index].name !== 'web_fetch') return null;
    const call = calls[index];
    recovery = {
      ...recovery,
      wire: recovery.wire.filter(
        message =>
          !(message.role === 'tool' && message.tool_call_id === call.id),
      ),
      produced: recovery.produced.filter(
        message =>
          !(message.role === 'tool' && message.toolCallId === call.id),
      ),
      phase: 'tools',
      nextToolCallIndex: index,
      streamed: '',
      finalText: '',
    };
    completedToolCallIds = completedToolCallIds.filter(id => id !== call.id);
  }
  const plan = checkpoint.plan.map(step => {
    if (stepId && step.id !== stepId) return step;
    if (step.status === 'done' && !recovery) return step;
    return {
      ...step,
      status: 'pending' as const,
      output: undefined,
      error: undefined,
    };
  });
  return {
    ...checkpoint,
    plan,
    recovery,
    completedToolCallIds,
    status: 'paused',
    actions: appendAction(
      checkpoint.actions,
      {
        kind: 'status',
        stepId,
        message: stepId
          ? `Retry requested for ${stepId}; no external side effect was replayed.`
          : 'Retry requested from the last safe checkpoint.',
      },
      now,
    ),
    updatedAt: now,
  };
}

export function resumeCheckpoint(
  checkpoint: AgentCheckpoint,
  now = Date.now(),
): AgentCheckpoint | null {
  if (!canResumeCheckpoint(checkpoint)) return null;
  return {
    ...checkpoint,
    status: 'running',
    actions: appendAction(
      checkpoint.actions,
      { kind: 'status', message: 'Resumed from a safe checkpoint.' },
      now,
    ),
    updatedAt: now,
  };
}
