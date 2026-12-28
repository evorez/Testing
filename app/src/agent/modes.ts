/**
 * Chat modes (V2 section 13 / EV-REQ-029.1).
 *
 * A mode is a named bundle over behaviour this build really has:
 * whether the local tool loop runs, whether network tools are
 * offered (the global Settings gate always wins — a mode can
 * request, never override), whether the reasoning channel is
 * requested, and a short instruction added to the system prompt.
 * Modes never promise capabilities the transport lacks: cloud
 * turns run no local tools (see the runner), so mode tool flags
 * apply to local turns only.
 */

export type ChatMode =
  | 'chat'
  | 'think'
  | 'research'
  | 'agent'
  | 'code'
  | 'study'
  | 'write';

export type ModeEffect = {
  mode: ChatMode;
  label: string;
  blurb: string;
  /** Run the local tool loop. */
  tools: boolean;
  /** Offer network tools (only ever true when the global gate is on). */
  networkTools: boolean;
  /** Request the model's reasoning channel for this turn. */
  thinking: boolean;
  /** Extra instruction appended to the system prompt, or null. */
  systemSuffix: string | null;
};

type ModeDef = Omit<ModeEffect, 'networkTools' | 'thinking' | 'mode'> & {
  mode: ChatMode;
  tools: boolean;
  thinking: boolean;
};

export const CHAT_MODES: ModeDef[] = [
  {
    mode: 'chat',
    label: 'Chat',
    blurb: 'Plain conversation. No tools.',
    tools: false,
    thinking: false,
    systemSuffix: null,
  },
  {
    mode: 'think',
    label: 'Think',
    blurb: 'Asks the model to reason before answering.',
    tools: false,
    thinking: true,
    systemSuffix:
      'Reason carefully step by step before answering. Keep the reasoning brief and put the answer last.',
  },
  {
    mode: 'research',
    label: 'Research',
    blurb: 'Fetches pages (when network tools are on) and cites sources.',
    tools: true,
    thinking: false,
    systemSuffix:
      'Research the question using fetched pages when available. Cite the source URL for every claim taken from a page, and say plainly when a source could not be read. Never invent a citation.',
  },
  {
    mode: 'agent',
    label: 'Agent',
    blurb: 'Uses calculator, files and (when enabled) the web.',
    tools: true,
    thinking: false,
    systemSuffix:
      'Use tools when they would make the answer more accurate. Prefer the calculator over mental arithmetic.',
  },
  {
    mode: 'code',
    label: 'Code',
    blurb: 'Programming help with local tools for checking numbers.',
    tools: true,
    thinking: false,
    systemSuffix:
      'You are helping with programming. Give complete, runnable code in fenced blocks, name the language, and note important caveats. Do not claim to have run code you did not run.',
  },
  {
    mode: 'study',
    label: 'Study',
    blurb: 'Patient tutoring: explanations, examples, check-ins.',
    tools: false,
    thinking: false,
    systemSuffix:
      'Act as a patient tutor. Explain step by step with a concrete example, then ask one short check-in question so the learner can confirm understanding.',
  },
  {
    mode: 'write',
    label: 'Write',
    blurb: 'Drafting and polishing prose.',
    tools: false,
    thinking: false,
    systemSuffix:
      'Help with writing: drafting, rewriting and polishing. Match the requested tone and length; offer the revised text directly.',
  },
];

export function isChatMode(v: unknown): v is ChatMode {
  return CHAT_MODES.some(m => m.mode === v);
}

/**
 * The mode a settings object actually means. An explicit chatMode
 * wins; older settings (the agentMode boolean) map onto 'agent' /
 * 'chat' so upgrades keep the behaviour they had.
 */
export function resolveMode(settings: {
  chatMode?: ChatMode;
  agentMode?: boolean;
}): ChatMode {
  if (settings.chatMode && isChatMode(settings.chatMode)) {
    return settings.chatMode;
  }
  return settings.agentMode ? 'agent' : 'chat';
}

export function modeEffect(
  mode: ChatMode,
  opts: { allowNetworkTools: boolean; enableThinking: boolean },
): ModeEffect {
  const def = CHAT_MODES.find(m => m.mode === mode) ?? CHAT_MODES[0];
  return {
    mode: def.mode,
    label: def.label,
    blurb: def.blurb,
    tools: def.tools,
    // The user's global network gate is absolute: a mode can
    // narrow what is offered, never widen it.
    networkTools: def.tools && opts.allowNetworkTools,
    thinking: def.thinking || (mode === 'chat' && opts.enableThinking),
    systemSuffix: def.systemSuffix,
  };
}

/** Cycle for the composer chip: chat → think → research → agent → code → study → write → chat. */
export function nextMode(mode: ChatMode): ChatMode {
  const index = CHAT_MODES.findIndex(m => m.mode === mode);
  return CHAT_MODES[(index + 1) % CHAT_MODES.length].mode;
}

export function modeLabel(mode: ChatMode): string {
  return CHAT_MODES.find(m => m.mode === mode)?.label ?? 'Chat';
}
