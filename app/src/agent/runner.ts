import type { ChatMessage, ChatSettings, QuoteRef, ToolCall } from '../types';
import { formatUserContent, wireContentFor } from './quotes';
import { toolDefinitions, runTool, type ToolContext } from './tools';
import { streamChat, type CloudStreamMetadata } from '../llama/cloud/client';
import { modeEffect, resolveMode } from './modes';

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
  const startedAt = Date.now();

  // Mode (V2 section 13) decides tools/thinking/instruction for
  // this turn. The network gate inside toolCtx is the user's
  // global one — the mode never widens it.
  const effect = modeEffect(resolveMode(settings), {
    allowNetworkTools: toolCtx.allowNetwork,
    enableThinking: settings.enableThinking,
  });
  const wire = toWire(history, settings);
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

  const useTools = effect.tools;
  const tools = useTools
    ? toolDefinitions(effect.networkTools)
    : undefined;
  const limits: AgentLimits = { ...DEFAULT_AGENT_LIMITS, ...options.limits };

  const produced: ChatMessage[] = [];
  let toolCallsUsed = 0;
  let timeBudgetHit = false;

  for (let turn = 0; turn < (useTools ? limits.maxTurns : 1); turn += 1) {
    if (turn > 0 && Date.now() - startedAt > limits.maxTurnMs) {
      timeBudgetHit = true;
      break;
    }
    let streamed = '';
    let result: any;

    try {
      result = await ctx.completion(
        {
          messages: wire,
          ...(tools ? { tools } : {}),
          n_predict: settings.maxTokens,
          temperature: settings.temperature,
          top_p: settings.topP,
          stop: ['</s>', '<|im_end|>', '<|eot_id|>'],
          ...(effect.thinking
            ? { enable_thinking: true, reasoning_format: 'auto' as const }
            : {}),
        } as any,
        (token: any) => {
          const piece: string = token?.token ?? '';
          if (piece) {
            streamed += piece;
            events?.onDelta?.(piece);
          }
        },
      );
    } catch (err) {
      const message = `Generation failed: ${(err as Error).message}`;
      produced.push({
        id: `m_${Date.now()}_err`,
        role: 'assistant',
        content: message,
        isError: true,
        createdAt: Date.now(),
      });
      events?.onDone?.(produced);
      return produced;
    }

    const toolCalls = (result?.tool_calls ?? []) as Array<{
      function: { name: string; arguments: string };
      id?: string;
    }>;

    const elapsed = (Date.now() - startedAt) / 1000;
    const predicted = Number(result?.tokens_predicted ?? 0);
    const tps = elapsed > 0 ? predicted / elapsed : 0;

    // No tool calls (or the model produced empty output) → this turn is done.
    if (!toolCalls.length) {
      produced.push({
        id: `m_${Date.now()}_${turnCounter++}`,
        role: 'assistant',
        content: result?.content ?? streamed,
        createdAt: Date.now(),
        tps,
        stats: {
          // tokens only when the engine actually reported them.
          tokens: predicted > 0 ? predicted : undefined,
          seconds: elapsed,
          source: 'measured',
        },
      });
      events?.onDone?.(produced);
      return produced;
    }

    // The model asked for tools. Record the assistant turn and run them.
    const parsedCalls: ToolCall[] = toolCalls.map((c, i) => {
      let args: Record<string, unknown> = {};
      try {
        args = c.function.arguments ? JSON.parse(c.function.arguments) : {};
      } catch {
        args = {};
      }
      return {
        id: c.id ?? `call_${Date.now()}_${i}`,
        name: c.function.name,
        args,
      };
    });

    wire.push({
      role: 'assistant',
      content: result?.content ?? streamed,
      tool_calls: parsedCalls.map(c => ({
        type: 'function' as const,
        function: { name: c.name, arguments: JSON.stringify(c.args) },
      })),
    });

    produced.push({
      id: `m_${Date.now()}_${turnCounter++}`,
      role: 'assistant',
      content: result?.content ?? streamed,
      toolCalls: parsedCalls,
      createdAt: Date.now(),
    });

    for (const call of parsedCalls) {
      events?.onToolStart?.(call);
      let output: string;
      if (toolCallsUsed >= limits.maxToolCalls) {
        // Budget exhausted: the call is recorded (the model sees
        // why) but nothing runs.
        output =
          `Error: tool budget for this turn is exhausted ` +
          `(${limits.maxToolCalls} calls). Answer with what you have.`;
      } else {
        toolCallsUsed += 1;
        output = await runTool(call.name, call.args, toolCtx);
      }
      const isError = output.startsWith('Error:');
      events?.onToolEnd?.(call, output, isError);

      wire.push({
        role: 'tool',
        content: output,
        tool_call_id: call.id,
      });
      produced.push({
        id: `m_${Date.now()}_${turnCounter++}`,
        role: 'tool',
        content: output,
        toolCallId: call.id,
        toolName: call.name,
        // The citation handle: which page this came from.
        toolSourceUrl:
          call.name === 'web_fetch' &&
          typeof call.args.url === 'string'
            ? call.args.url
            : undefined,
        isError,
        createdAt: Date.now(),
      });
    }

    // Let the user read what the tool did before the next model turn.
    if (turn < limits.maxTurns - 1) {
      await new Promise<void>(resolve => setTimeout(resolve, 50));
    }
    if (Date.now() - startedAt > limits.maxTurnMs) {
      timeBudgetHit = true;
      break;
    }
  }

  if (timeBudgetHit) {
    produced.push({
      id: `m_${Date.now()}_${turnCounter++}`,
      role: 'assistant',
      content:
        'I stopped here because this turn reached its time budget. ' +
        'The steps above show what was done; ask me to continue from there.',
      createdAt: Date.now(),
    });
    events?.onDone?.(produced);
    return produced;
  }

  // Ran out of turns — ask the model to commit to an answer.
  wire.push({
    role: 'user',
    content:
      'You have used all available tool calls. Answer now using only the ' +
      'information gathered above.',
  });

  let finalText = '';
  try {
    const final = await ctx.completion(
      {
        messages: wire,
        n_predict: settings.maxTokens,
        temperature: settings.temperature,
        top_p: settings.topP,
      } as any,
      (token: any) => {
        const piece: string = token?.token ?? '';
        if (piece) {
          finalText += piece;
          events?.onDelta?.(piece);
        }
      },
    );
    finalText = final?.content ?? finalText;
  } catch {
    // fall back to whatever streamed
  }

  produced.push({
    id: `m_${Date.now()}_${turnCounter++}`,
    role: 'assistant',
    content: finalText,
    createdAt: Date.now(),
  });
  events?.onDone?.(produced);
  return produced;
}
