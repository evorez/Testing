import type { ChatMessage, ChatSettings, QuoteRef, ToolCall } from '../types';
import { formatUserContent, wireContentFor } from './quotes';
import { toolDefinitions, runTool, type ToolContext } from './tools';
import { streamChat, type CloudStreamMetadata } from '../llama/cloud/client';
import { modeEffect, resolveMode } from './modes';
import {
  appendAction,
  canRestoreCheckpoint,
  createAgentPlan,
  createCheckpoint,
  parseCheckpoint,
  updatePlanStep,
  type AgentAction,
  type AgentCheckpoint,
  type AgentPlanStep,
  type AgentRecoveryState,
  type AgentWireMessage,
} from './plan';
import { toolApproval } from './tools';

/**
 * The agent loop.
 *
 * A plain chat turn is: prompt → one completion → text.
 * An agent turn is a loop:
 *
 *   model → tool_calls → executor runs them → results appended as
 *   role:"tool" messages → model again → ... → final text
 *
 * The loop is capped so a confused 1B model can't spin forever burning your
 * battery. Real phones thermal-throttle fast.
 */

export const MAX_AGENT_TURNS = 5;

/**
 * Hard bounds for one user turn (V2 section 13 / EV-REQ-029.5).
 * The turn loop, the tool budget and the clock all stop the
 * agent — the model is then asked to commit to an answer from
 * what it gathered, or the stop is labelled in the transcript.
 * Injectable per-run for tests; the defaults are the product.
 */
export type AgentLimits = {
  maxTurns: number;
  maxToolCalls: number;
  maxTurnMs: number;
};

export const DEFAULT_AGENT_LIMITS: AgentLimits = {
  maxTurns: MAX_AGENT_TURNS,
  maxToolCalls: 12,
  maxTurnMs: 180_000,
};

/** llama.rn's message shape (extra fields pass straight through to the template). */
type WireMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    type: 'function';
    function: { name: string; arguments: string };
  }>;
};

export type RunEvents = {
  /** Streamed assistant text. */
  onDelta?: (text: string) => void;
  /** A tool is about to run. */
  onToolStart?: (call: ToolCall) => void;
  /** A tool finished. */
  onToolEnd?: (call: ToolCall, output: string, isError: boolean) => void;
  /** Provider-reported identity/usage, when the provider supplies it. */
  onMetadata?: (metadata: CloudStreamMetadata) => void;
  /** Editable plan and readable action-log updates for agent modes. */
  onPlan?: (plan: AgentPlanStep[]) => void;
  onAction?: (action: AgentAction) => void;
  onCheckpoint?: (checkpoint: AgentCheckpoint) => void;
  onPaused?: (checkpoint: AgentCheckpoint) => void;
  /** Return true only after the user explicitly approves this action. */
  onApprovalRequest?: (call: ToolCall) => boolean | Promise<boolean>;
  /** The whole turn is done. */
  onDone?: (messages: ChatMessage[]) => void;
};

export type RunOptions = {
  ctx: any;
  history: ChatMessage[];
  userInput: string;
  /** The quote attached to this turn's user message, when it is a reply. */
  quote?: QuoteRef;
  settings: ChatSettings;
  toolCtx: ToolContext;
  events?: RunEvents;
  /** Override the agent bounds for this turn (tests, power users). */
  limits?: Partial<AgentLimits>;
  /** Stable identity for persisted recovery checkpoints. */
  turnId?: string;
  conversationId?: string;
  /** Null means an explicitly unbound chat; undefined is legacy callers. */
  agentId?: string | null;
  initialPlan?: AgentPlanStep[];
  /** A validated checkpoint explicitly chosen by the owner for recovery. */
  checkpoint?: AgentCheckpoint;
  /** True only after resumeCheckpoint was called by the owner's Resume action. */
  resumeConfirmed?: boolean;
  /** Cooperative controls checked during streaming, approval and tool steps. */
  control?: {
    signal?: { aborted?: boolean; pauseRequested?: boolean };
    /** Optional event source for immediate interruption; polling is the fallback. */
    subscribe?: (listener: () => void) => () => void;
  };
};

/**
 * A turn that runs on somebody else's server.
 *
 * The same shape as a local turn — history in, text out — but the model
 * is a provider's, so the request goes out over the network and the
 * answer comes back as a stream of pieces.
 *
 * Tools are not used here. Every provider has its own idea of what a
 * tool call looks like, and the local tools reach into this phone's
 * storage — a remote model has no business doing that. So a cloud turn
 * is a plain conversation.
 */
export type CloudRunOptions = {
  providerId: string;
  apiKey: string;
  baseUrl?: string;
  model: string;
  history: ChatMessage[];
  userInput: string;
  /** The quote attached to this turn's user message, when it is a reply. */
  quote?: QuoteRef;
  settings: ChatSettings;
  /** Flipped to true to stop the turn. */
  signal?: { aborted: boolean };
  events?: RunEvents;
  /**
   * Attached image (V2 section 20), sent as a data URL part of the
   * user message. Cloud turns only — local turns refuse images
   * honestly (the vision projector is not loaded in this build).
   */
  image?: { name: string; dataUrl: string };
};

let turnCounter = 0;

function toWire(history: ChatMessage[], settings: ChatSettings): WireMessage[] {
  const messages: WireMessage[] = [
    { role: 'system', content: settings.systemPrompt },
  ];

  for (const m of history) {
    if (m.role === 'tool') {
      messages.push({
        role: 'tool',
        content: m.content,
        ...(m.toolCallId ? { tool_call_id: m.toolCallId } : {}),
      });
      continue;
    }
    if (m.role === 'assistant' && m.toolCalls?.length) {
      messages.push({
        role: 'assistant',
        content: m.content,
        tool_calls: m.toolCalls.map(c => ({
          type: 'function' as const,
          function: { name: c.name, arguments: JSON.stringify(c.args) },
        })),
      });
      continue;
    }
    // A stored user message that was a reply carries its quote into
    // the assembled prompt, formatted once at this single point.
    messages.push({
      role: m.role,
      content: m.role === 'user' ? wireContentFor(m) : m.content,
    });
  }

  return messages;
}

export async function runCloudTurn(
  options: CloudRunOptions,
): Promise<ChatMessage[]> {
  const {
    providerId,
    apiKey,
    baseUrl,
    model,
    history,
    userInput,
    settings,
    signal,
    events,
    quote,
  } = options;

  const messages: Array<{ role: string; content: any }> = toWire(
    history,
    settings,
  ).map(m => ({
    role: m.role,
    content: m.content,
  }));
  const userText = formatUserContent(userInput, quote);
  messages.push({
    role: 'user',
    content: options.image
      ? [
          { type: 'text' as const, text: userText },
          {
            type: 'image_url' as const,
            image_url: { url: options.image.dataUrl },
          },
        ]
      : userText,
  });

  const startedAt = Date.now();
  let streamMetadata: CloudStreamMetadata = {};

  try {
    const text = await streamChat(
      {
        providerId,
        apiKey,
        baseUrl,
        model,
        messages,
        temperature: settings.temperature,
        topP: settings.topP,
        maxTokens: settings.maxTokens,
        signal,
      },
      piece => events?.onDelta?.(piece),
      metadata => {
        streamMetadata = metadata;
        events?.onMetadata?.(metadata);
      },
    );

    const elapsed = (Date.now() - startedAt) / 1000;
    // Estimated from text length (≈4 chars/token). The local path
    // measures the engine's own token count; this path must not
    // borrow that authority — stats.source says 'estimated' and
    // no token count is recorded.
    const tps = elapsed > 0 ? text.length / 4 / elapsed : 0;

    const produced: ChatMessage[] = [
      {
        id: `m_${Date.now()}_${turnCounter++}`,
        role: 'assistant',
        content: text,
        configuredModelId: `cloud:${providerId}:${model}`,
        ...(streamMetadata.model ? { servedModelId: streamMetadata.model } : {}),
        ...(streamMetadata.usage ? { providerUsage: streamMetadata.usage } : {}),
        createdAt: Date.now(),
        tps,
        stats: { seconds: elapsed, source: 'estimated' },
      },
    ];
    events?.onDone?.(produced);
    return produced;
  } catch (err) {
    const produced: ChatMessage[] = [
      {
        id: `m_${Date.now()}_err`,
        role: 'assistant',
        content: `The provider could not answer: ${(err as Error).message}`,
        isError: true,
        createdAt: Date.now(),
      },
    ];
    events?.onDone?.(produced);
    return produced;
  }
}

export async function runTurn(options: RunOptions): Promise<ChatMessage[]> {
  const { ctx, history, settings, toolCtx, events } = options;
  const mode = resolveMode(settings);
  const effect = modeEffect(mode, {
    allowNetworkTools: toolCtx.allowNetwork,
    enableThinking: settings.enableThinking,
  });
  const useTools = effect.tools;
  const tools = useTools
    ? toolDefinitions(effect.networkTools, toolCtx)
    : undefined;
  const limits: AgentLimits = { ...DEFAULT_AGENT_LIMITS, ...options.limits };
  const maxTurns = useTools ? limits.maxTurns : 1;

  const suppliedCheckpoint = options.checkpoint
    ? parseCheckpoint(options.checkpoint)
    : null;
  if (options.checkpoint && !suppliedCheckpoint) {
    throw new Error('The saved agent checkpoint is invalid or incomplete.');
  }
  if (
    suppliedCheckpoint &&
    ((options.agentId === undefined &&
      suppliedCheckpoint.agentId !== undefined) ||
      (options.agentId !== undefined &&
        (suppliedCheckpoint.agentId === undefined ||
          (suppliedCheckpoint.agentId ?? null) !== options.agentId)))
  ) {
    throw new Error(
      'This checkpoint belongs to a different agent or has no verified owner. Reassign the conversation before resuming it.',
    );
  }
  if (
    suppliedCheckpoint &&
    (suppliedCheckpoint.conversationId ?? null) !==
      (options.conversationId ?? null)
  ) {
    throw new Error(
      'This checkpoint belongs to a different conversation or has no verified conversation owner. Open its original chat before resuming it.',
    );
  }
  const recovered = suppliedCheckpoint?.recovery;
  if (suppliedCheckpoint && !recovered) {
    throw new Error('This checkpoint has no restorable execution state.');
  }
  const explicitlyResumed =
    options.resumeConfirmed === true &&
    suppliedCheckpoint?.status === 'running' &&
    !suppliedCheckpoint.hasExternalSideEffects;
  if (
    suppliedCheckpoint &&
    !canRestoreCheckpoint(suppliedCheckpoint) &&
    !explicitlyResumed
  ) {
    throw new Error(
      'This checkpoint cannot be resumed automatically. Review its action log; external side effects require a fresh, explicitly approved action.',
    );
  }

  const clone = <T,>(value: T): T =>
    JSON.parse(JSON.stringify(value)) as T;
  const wire: AgentWireMessage[] = recovered
    ? clone(recovered.wire)
    : toWire(history, settings);
  if (!recovered) {
    if (effect.systemSuffix && wire[0]?.role === 'system') {
      wire[0] = {
        role: 'system',
        content: `${wire[0].content}\n\n${effect.systemSuffix}`,
      };
    }
    wire.push({
      role: 'user',
      content: formatUserContent(options.userInput, options.quote),
    });
  }

  // produced contains the whole turn, including restored cards. ChatScreen
  // deduplicates by stable id when it persists the result.
  const produced: ChatMessage[] = recovered
    ? clone(recovered.produced).filter(message => !message.stopped)
    : [];
  let plan: AgentPlanStep[] = suppliedCheckpoint
    ? clone(suppliedCheckpoint.plan).map(step =>
        step.status === 'running' ? { ...step, status: 'pending' } : step,
      )
    : clone(options.initialPlan ?? createAgentPlan(mode, options.userInput));
  let actions: AgentAction[] = suppliedCheckpoint
    ? clone(suppliedCheckpoint.actions)
    : [];
  const completedToolCallIds = new Set<string>(
    suppliedCheckpoint?.completedToolCallIds ?? [],
  );
  let hasExternalSideEffects =
    suppliedCheckpoint?.hasExternalSideEffects === true;
  let turn = recovered?.turn ?? 0;
  let toolCallsUsed = recovered?.toolCallsUsed ?? 0;
  const startedAt = Date.now() - (recovered?.elapsedMs ?? 0);
  let phase: AgentRecoveryState['phase'] = recovered?.phase ?? 'completion';
  let pendingToolCalls: ToolCall[] = recovered
    ? clone(recovered.pendingToolCalls)
    : [];
  let nextToolCallIndex = recovered?.nextToolCallIndex ?? 0;
  let streamed = '';
  let finalText = '';
  let stopRecorded = false;
  let doneNotified = false;
  const turnId =
    options.turnId ??
    suppliedCheckpoint?.turnId ??
    `turn_${Date.now()}_${turnCounter++}`;

  const elapsedMs = () => Math.max(0, Date.now() - startedAt);
  const controlKind = (): 'abort' | 'pause' | null => {
    if (options.control?.signal?.aborted) return 'abort';
    if (options.control?.signal?.pauseRequested) return 'pause';
    return null;
  };
  const emitPlan = () => events?.onPlan?.(clone(plan));
  const publishCheckpoint = (
    status: AgentCheckpoint['status'],
  ): AgentCheckpoint => {
    const recovery: AgentRecoveryState = {
      wire: clone(wire),
      produced: clone(produced),
      turn,
      toolCallsUsed,
      elapsedMs: elapsedMs(),
      phase,
      pendingToolCalls: clone(pendingToolCalls),
      nextToolCallIndex,
      streamed,
      finalText,
    };
    const checkpoint = createCheckpoint({
      turnId,
      conversationId: options.conversationId,
      agentId:
        options.agentId !== undefined
          ? options.agentId
          : suppliedCheckpoint?.agentId,
      mode,
      plan: clone(plan),
      actions: clone(actions),
      status,
      hasExternalSideEffects,
      completedToolCallIds: [...completedToolCallIds],
      recovery,
    });
    events?.onCheckpoint?.(checkpoint);
    return checkpoint;
  };
  const recordAction = (
    action: Omit<AgentAction, 'at'>,
    checkpointStatus?: AgentCheckpoint['status'],
  ) => {
    actions = appendAction(actions, action);
    events?.onAction?.(actions[actions.length - 1]);
    if (checkpointStatus) publishCheckpoint(checkpointStatus);
  };
  const notifyDone = (status: AgentCheckpoint['status']) => {
    if (doneNotified) return produced;
    doneNotified = true;
    publishCheckpoint(status);
    events?.onDone?.(produced);
    return produced;
  };
  const stopNow = () => {
    if (!stopRecorded) {
      stopRecorded = true;
      produced.push({
        id: `m_${Date.now()}_${turnCounter++}`,
        role: 'assistant',
        content: 'Stopped by the user.',
        stopped: true,
        createdAt: Date.now(),
      });
    }
    recordAction({ kind: 'status', message: 'Stopped by the user.' });
    notifyDone('error');
    return true;
  };
  const pauseNow = () => {
    recordAction({
      kind: 'status',
      message: 'Paused at a safe boundary; review before resuming.',
    });
    const checkpoint = publishCheckpoint('paused');
    events?.onPaused?.(checkpoint);
    return true;
  };
  const stopIfRequested = () => {
    if (controlKind() !== 'abort') return false;
    return stopNow();
  };
  const pauseIfRequested = () => {
    if (controlKind() !== 'pause') return false;
    return pauseNow();
  };
  const stopActiveCompletion = () => {
    if (typeof ctx?.stopCompletion !== 'function') return;
    try {
      void Promise.resolve(ctx.stopCompletion()).catch(() => {});
    } catch {
      // The completion may already have finished.
    }
  };

  type ControlOutcome<T> =
    | { kind: 'value'; value: T }
    | { kind: 'abort' | 'pause' };

  /** Race a pending operation with cooperative pause/stop notifications. */
  const raceControl = async <T,>(
    promise: Promise<T>,
  ): Promise<ControlOutcome<T>> => {
    const signal = options.control?.signal;
    if (!signal) return { kind: 'value', value: await promise };
    let resolveObservation!: (outcome: ControlOutcome<T>) => void;
    const observation = new Promise<ControlOutcome<T>>(resolve => {
      resolveObservation = resolve;
    });
    const notify = () => {
      const kind = controlKind();
      if (kind) resolveObservation({ kind });
    };
    const unsubscribe = options.control?.subscribe?.(notify);
    // Plain mutable signals are supported by the existing API and tests.
    // The screen supplies subscribe for immediate native cancellation.
    const timer = options.control?.subscribe
      ? undefined
      : setInterval(notify, 25);
    notify();
    try {
      return await Promise.race<
        ControlOutcome<T> | { kind: 'value'; value: T }
      >([
        promise.then(value => ({ kind: 'value' as const, value })),
        observation,
      ]);
    } finally {
      unsubscribe?.();
      if (timer) clearInterval(timer);
    }
  };

  const runCompletion = async (
    params: Record<string, unknown>,
    onPiece: (piece: string) => void,
  ): Promise<ControlOutcome<any>> => {
    let active = true;
    const completion = Promise.resolve().then(() =>
      ctx.completion(params, (token: any) => {
        if (!active) return;
        const piece: string = token?.token ?? '';
        if (!piece) return;
        if (controlKind()) {
          active = false;
          stopActiveCompletion();
          return;
        }
        onPiece(piece);
      }),
    );
    try {
      const outcome = await raceControl(completion);
      if (outcome.kind !== 'value') {
        active = false;
        stopActiveCompletion();
        // The native promise may settle later; its handlers are already
        // attached, and this run will not consume a late result.
        void completion.catch(() => {});
      }
      return outcome;
    } catch (err) {
      const kind = controlKind();
      if (kind) return { kind };
      throw err;
    }
  };

  const parseCalls = (result: any): ToolCall[] =>
    ((result?.tool_calls ?? []) as Array<{
      function: { name: string; arguments: string };
      id?: string;
    }>).map((call, index) => {
      let args: Record<string, unknown> = {};
      try {
        const parsed = call.function.arguments
          ? JSON.parse(call.function.arguments)
          : {};
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          args = parsed;
        }
      } catch {
        args = {};
      }
      return {
        id: call.id ?? `call_${Date.now()}_${index}`,
        name: call.function.name,
        args,
      };
    });

  const appendToolResult = (call: ToolCall, output: string, isError: boolean) => {
    wire.push({ role: 'tool', content: output, tool_call_id: call.id });
    produced.push({
      id: `m_${Date.now()}_${turnCounter++}`,
      role: 'tool',
      content: output,
      toolCallId: call.id,
      toolName: call.name,
      toolSourceUrl:
        call.name === 'web_fetch' && typeof call.args.url === 'string'
          ? call.args.url
          : undefined,
      isError,
      createdAt: Date.now(),
    });
  };

  const timeBudgetStop = () => {
    const message =
      'I stopped here because this turn reached its time budget. ' +
      'The steps above show what was done; ask me to continue from there.';
    produced.push({
      id: `m_${Date.now()}_${turnCounter++}`,
      role: 'assistant',
      content: message,
      createdAt: Date.now(),
    });
    plan = updatePlanStep(plan, 'answer', { status: 'error', error: message });
    emitPlan();
    return notifyDone('error');
  };

  const handleControlOutcome = (outcome: ControlOutcome<any>): boolean => {
    if (outcome.kind === 'abort') return stopNow();
    if (outcome.kind === 'pause') return pauseNow();
    return false;
  };

  emitPlan();
  publishCheckpoint('running');

  while (true) {
    if (stopIfRequested()) return produced;
    if (pauseIfRequested()) return produced;

    if (phase === 'completion') {
      if (turn > 0 && elapsedMs() > limits.maxTurnMs) return timeBudgetStop();
      if (turn >= maxTurns) {
        wire.push({
          role: 'user',
          content:
            'You have used all available tool calls. Answer now using only the ' +
            'information gathered above.',
        });
        phase = 'final';
        finalText = '';
        publishCheckpoint('running');
        continue;
      }

      publishCheckpoint('running');
      let outcome: ControlOutcome<any>;
      try {
        outcome = await runCompletion(
          {
            messages: clone(wire),
            ...(tools ? { tools } : {}),
            n_predict: settings.maxTokens,
            temperature: settings.temperature,
            top_p: settings.topP,
            stop: ['</s>', '<|im_end|>', '<|eot_id|>'],
            ...(effect.thinking
              ? { enable_thinking: true, reasoning_format: 'auto' as const }
              : {}),
          },
          piece => {
            streamed += piece;
            events?.onDelta?.(piece);
          },
        );
      } catch (error) {
        const message = `Generation failed: ${(error as Error).message}`;
        produced.push({
          id: `m_${Date.now()}_err`,
          role: 'assistant',
          content: message,
          isError: true,
          createdAt: Date.now(),
        });
        plan = updatePlanStep(plan, 'answer', {
          status: 'error',
          error: message,
        });
        emitPlan();
        return notifyDone('error');
      }
      if (outcome.kind !== 'value') {
        handleControlOutcome(outcome);
        return produced;
      }
      if (stopIfRequested()) return produced;
      if (pauseIfRequested()) return produced;

      const result = outcome.value;
      const parsedCalls = parseCalls(result);
      const seconds = elapsedMs() / 1000;
      const predicted = Number(result?.tokens_predicted ?? 0);
      const tps = seconds > 0 ? predicted / seconds : 0;
      if (!parsedCalls.length) {
        const content = result?.content ?? streamed;
        produced.push({
          id: `m_${Date.now()}_${turnCounter++}`,
          role: 'assistant',
          content,
          createdAt: Date.now(),
          tps,
          stats: {
            tokens: predicted > 0 ? predicted : undefined,
            seconds,
            source: 'measured',
          },
        });
        plan = updatePlanStep(plan, 'understand', { status: 'done' });
        plan = updatePlanStep(plan, 'answer', {
          status: 'done',
          output: content,
        });
        emitPlan();
        return notifyDone('done');
      }

      wire.push({
        role: 'assistant',
        content: result?.content ?? streamed,
        tool_calls: parsedCalls.map(call => ({
          type: 'function' as const,
          function: {
            name: call.name,
            arguments: JSON.stringify(call.args),
          },
        })),
      });
      produced.push({
        id: `m_${Date.now()}_${turnCounter++}`,
        role: 'assistant',
        content: result?.content ?? streamed,
        toolCalls: parsedCalls,
        createdAt: Date.now(),
      });
      plan = updatePlanStep(plan, 'understand', { status: 'done' });
      pendingToolCalls = parsedCalls;
      nextToolCallIndex = 0;
      phase = 'tools';
      streamed = '';
      emitPlan();
      publishCheckpoint('running');
      continue;
    }

    if (phase === 'tools') {
      if (nextToolCallIndex >= pendingToolCalls.length) {
        if (elapsedMs() > limits.maxTurnMs) return timeBudgetStop();
        phase = 'completion';
        turn += 1;
        pendingToolCalls = [];
        nextToolCallIndex = 0;
        streamed = '';
        publishCheckpoint('running');
        continue;
      }

      const call = pendingToolCalls[nextToolCallIndex];
      if (stopIfRequested()) return produced;
      if (pauseIfRequested()) return produced;
      events?.onToolStart?.(call);
      const approval = toolApproval(call.name);
      const requiresApproval = approval !== undefined;
      const stepId = plan.some(step => step.id === 'tools')
        ? 'tools'
        : plan.find(
            step =>
              step.status === 'pending' ||
              step.status === 'running' ||
              step.status === 'error',
          )?.id ?? 'answer';
      plan = updatePlanStep(plan, stepId, {
        status: 'running',
        tool: call.name,
        toolCallId: call.id,
        error: undefined,
      });
      emitPlan();
      recordAction(
        {
          kind: 'tool-start',
          stepId,
          tool: call.name,
          message: `Requested ${call.name}`,
        },
        'running',
      );

      let output: string | undefined;
      let effectiveToolCtx = toolCtx;
      if (toolCallsUsed >= limits.maxToolCalls) {
        output = `Error: tool budget for this turn is exhausted (${limits.maxToolCalls} calls). Answer with what you have.`;
      } else {
        toolCallsUsed += 1;
        const standingApproved =
          approval === 'file-write'
            ? toolCtx.allowFileWrite === true
            : approval === 'external'
              ? call.name === 'web_fetch'
                ? toolCtx.allowNetwork
                : toolCtx.allowExternalActions === true
              : approval === 'cost'
                ? toolCtx.allowCostActions === true
                : false;
        if (call.name === 'web_fetch' && !toolCtx.allowNetwork) {
          output = 'Error: network tools are disabled.';
        } else if (requiresApproval && !standingApproved) {
          const approvalOutcome = await raceControl(
            Promise.resolve().then(() =>
              events?.onApprovalRequest
                ? events.onApprovalRequest(call)
                : false,
            ),
          );
          if (approvalOutcome.kind !== 'value') {
            handleControlOutcome(approvalOutcome);
            return produced;
          }
          if (stopIfRequested()) return produced;
          if (pauseIfRequested()) return produced;
          const granted = approvalOutcome.value === true;
          if (!granted) {
            output = `Error: approval is required before ${call.name} can run.`;
            recordAction({
              kind: 'status',
              stepId,
              tool: call.name,
              message: `Approval denied for ${call.name}; nothing was executed.`,
              isError: true,
            });
          } else if (approval === 'file-write') {
            effectiveToolCtx = { ...toolCtx, allowFileWrite: true };
          } else if (approval === 'external') {
            effectiveToolCtx = { ...toolCtx, allowExternalActions: true };
          } else if (approval === 'cost') {
            effectiveToolCtx = { ...toolCtx, allowCostActions: true };
          }
        }
        if (output === undefined) {
          if (stopIfRequested()) return produced;
          if (pauseIfRequested()) return produced;
          if (requiresApproval) {
            // Mark at execution, never at request or denial. Even an error
            // after invocation is not safe to replay automatically.
            hasExternalSideEffects = true;
            publishCheckpoint('running');
          }
          output = await runTool(call.name, call.args, effectiveToolCtx);
        }
      }
      if (output === undefined) output = 'Error: tool did not run.';
      const isError = output.startsWith('Error:');
      if (!isError) completedToolCallIds.add(call.id);
      events?.onToolEnd?.(call, output, isError);
      // Advance before publishing: a pause after this point must not execute
      // the same call again when the checkpoint is restored.
      nextToolCallIndex += 1;
      appendToolResult(call, output, isError);
      plan = updatePlanStep(plan, stepId, {
        status: isError ? 'error' : 'done',
        output,
        ...(isError ? { error: output } : {}),
      });
      if (call.name === 'web_fetch' && !isError) {
        plan = updatePlanStep(plan, 'sources', {
          status: 'done',
          sourceUrl:
            typeof call.args.url === 'string' ? call.args.url : undefined,
          output,
        });
      }
      emitPlan();
      recordAction(
        {
          kind: 'tool-end',
          stepId,
          tool: call.name,
          message: isError
            ? `${call.name} failed: ${output}`
            : `${call.name} completed`,
          isError,
        },
        'running',
      );
      if (stopIfRequested()) return produced;
      if (pauseIfRequested()) return produced;
      continue;
    }

    // Final bounded answer after the tool/turn budget is exhausted.
    publishCheckpoint('running');
    let outcome: ControlOutcome<any>;
    try {
      outcome = await runCompletion(
        {
          messages: clone(wire),
          n_predict: settings.maxTokens,
          temperature: settings.temperature,
          top_p: settings.topP,
        },
        piece => {
          finalText += piece;
          events?.onDelta?.(piece);
        },
      );
    } catch {
      // Preserve the original final-answer fallback: if the last native
      // completion fails, return whatever was streamed instead of rejecting
      // the whole turn. Cooperative pause/stop still wins immediately.
      const kind = controlKind();
      if (kind) {
        handleControlOutcome({ kind });
        return produced;
      }
      outcome = { kind: 'value', value: undefined };
    }
    if (outcome.kind !== 'value') {
      handleControlOutcome(outcome);
      return produced;
    }
    if (stopIfRequested()) return produced;
    if (pauseIfRequested()) return produced;
    const content = outcome.value?.content ?? finalText;
    produced.push({
      id: `m_${Date.now()}_${turnCounter++}`,
      role: 'assistant',
      content,
      createdAt: Date.now(),
    });
    plan = updatePlanStep(plan, 'answer', {
      status: 'done',
      output: content,
    });
    emitPlan();
    return notifyDone('done');
  }
}
