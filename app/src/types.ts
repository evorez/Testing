/**
 * Shared types for Evorez Ai — a fully offline AI assistant for Android/iOS.
 */

export type Role = 'system' | 'user' | 'assistant' | 'tool';

/**
 * A quoted excerpt attached to a message (V2 spec section 16).
 *
 * The reference and the snapshot are different things: the reference
 * names the source message so a tap can jump back to it, while the
 * excerpt is the exact text that was approved at quote time. Editing
 * or trimming the source later does not rewrite what was quoted.
 */
export type QuoteRef = {
  /** Stable id of the source message. Separate from any branch parent. */
  sourceMessageId: string;
  /** Exact excerpt approved by the user (snapshot, not a live link). */
  excerpt: string;
  /** Who wrote the source: "You" for user messages, model label otherwise. */
  authorLabel: string;
  /** Role of the source message at quote time. */
  sourceRole: 'user' | 'assistant';
  /** Whole message, or an exact user selection within it. */
  kind: 'message' | 'selection';
  /**
   * Conversation the source lives in, when quoted across chats.
   * Absent for same-chat quotes. The excerpt stays a snapshot —
   * this is provenance for the jump-unavailable message, not a link.
   */
  sourceConversationId?: string;
};

export type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  /** The quote this message replies to, when it is a reply. */
  quote?: QuoteRef;
  /** Display name of the model that produced an assistant message. */
  modelLabel?: string;
  /**
   * Name of an image attached to this user message (V2 section 20).
   * The image data itself is not stored in the transcript.
   */
  imageName?: string;
  /** Set when the assistant requested a tool. */
  toolCalls?: ToolCall[];
  /** Set on role === 'tool'. */
  toolCallId?: string;
  toolName?: string;
  /**
   * URL a fetch tool read (V2 section 14): the citation handle.
   * Rendered as a source chip that opens the page; absent when
   * the tool has no source.
   */
  toolSourceUrl?: string;
  /** True when a tool returned an error. */
  isError?: boolean;
  createdAt: number;
  /** Tokens/sec measured for this turn (assistant messages only). */
  tps?: number;
  /**
   * Where `tps` came from (V2 section 09). Local turns measure the
   * engine's reported token count over wall-clock time. Cloud
   * turns estimate from text length because this build does not
   * read provider usage — the estimate is labelled, never dressed
   * as a measurement, and no token count is shown for it.
   */
  stats?: {
    tokens?: number;
    seconds?: number;
    source: 'measured' | 'estimated';
  };
  /**
   * True when generation was stopped before finishing. The partial
   * text is preserved and labelled, never silently presented as a
   * complete answer (V2 section 16).
   */
  stopped?: boolean;
  /**
   * Previous contents of an edited user message, oldest first.
   * Editing replaces the live content and keeps the history here —
   * revisions are never silently discarded (V2 section 16).
   */
  revisions?: string[];
};

export type ToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
};

export type ToolResult = {
  callId: string;
  name: string;
  output: string;
  isError?: boolean;
};

export type ModelEntry = {
  /** Stable id, usually "<repo>@<file>". */
  id: string;
  /** Display name. */
  name: string;
  /** HuggingFace repo id, e.g. "bartowski/Llama-3.2-3B-Instruct-GGUF". */
  repo: string;
  /** Exact file name inside the repo. */
  file: string;
  /** Parameter count label, e.g. "3B". */
  params: string;
  quant: string;
  family: string;
  license: string;
  /** True for abliterated / refusal-removed builds. */
  uncensored: boolean;
  /** Multilingual friendly (good for Indic languages / Urdu). */
  multilingual?: boolean;
  /** Vision-capable (needs a separate mmproj file). */
  vision?: boolean;
  /** Optional companion file (e.g. mmproj for vision models). */
  companionFile?: string;
  notes?: string;
  /** Bytes — filled in live from the HuggingFace API when known. */
  sizeBytes?: number;
  /**
   * Trusted SHA-256 of the exact file (the Hub's LFS oid), when known.
   * A download is verified against it before the file is committed;
   * absent means there was no trusted hash to check against.
   */
  sha256?: string;
  /** How many people gave the model a like on the Hub. */
  likes?: number;
  /** How many times the model was downloaded from the Hub. */
  downloads?: number;
  /** Local file path once downloaded. */
  localPath?: string;
  /**
   * When set, this model lives on a provider rather than on this device.
   *
   * The catalogue holds local models and cloud models together, so
   * everything that draws a model — the picker, the header, the
   * composer's chip — works the same for both.
   */
  cloud?: {
    /** Which provider serves it. */
    providerId: string;
    /** The exact id the provider wants. */
    modelId: string;
  };
  /**
   * What the file actually is.
   *
   * `adapter` is a LoRA — a small file that only makes sense applied to
   * some base model. It cannot be loaded on its own, and saying so is
   * far more useful than llama.cpp's bare "Failed to load model".
   */
  kind?: 'model' | 'adapter';
};

export type DeviceProfile = {
  /** Total physical RAM in MB (as reported by the OS). */
  totalRamMb: number;
  /** How much of that the OS typically keeps free. */
  usableRamMb: number;
  /** Number of CPU cores. */
  cores: number;
  /** Rough chipset name if detectable. */
  soc?: string;
  /** Whether a GPU backend was detected. */
  hasGpu: boolean;
};

export type ChatSettings = {
  systemPrompt: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  contextSize: number;
  threads: number;
  gpuLayers: number;
  /**
   * Enable the tool-calling agent loop. Legacy: superseded by
   * `chatMode` (V2 section 13). Kept so settings saved by older
   * builds still resolve (true → 'agent' mode).
   */
  agentMode: boolean;
  /** Active chat mode (V2 section 13); absent on legacy settings. */
  chatMode?: import('./agent/modes').ChatMode;
  /** Enable the "thinking"/reasoning parser for models that support it. */
  enableThinking: boolean;
  /**
   * Extra stop sequences (V2 section 21 / EV-REQ-037.2), appended
   * to the built-in model tokens. Undefined on legacy settings.
   */
  stopSequences?: string[];
};

/**
 * Per-model sampling overrides (EV-REQ-037.2): what applies to one
 * catalog model, kept apart from the shared generation settings so
 * switching models does not silently change them back.
 */
export type ModelSamplingOverride = {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  stopSequences?: string[];
};

/** Merge a per-model override over the shared settings. */
export function applyModelOverride<S extends ChatSettings>(
  settings: S,
  override: ModelSamplingOverride | undefined,
): S {
  if (!override) return settings;
  return {
    ...settings,
    temperature: override.temperature ?? settings.temperature,
    topP: override.topP ?? settings.topP,
    maxTokens: override.maxTokens ?? settings.maxTokens,
    stopSequences:
      override.stopSequences ?? settings.stopSequences,
  };
}

/** Built-in end tokens every local turn already stops on. */
export const BUILTIN_STOP_SEQUENCES: readonly string[] = [
  '</s>',
  '<|im_end|>',
  '<|eot_id|>',
];

export const DEFAULT_SETTINGS: ChatSettings = {
  systemPrompt:
    'You are Evorez Ai, a helpful assistant running fully offline on the user’s device. ' +
    'Be concise, accurate and practical. Use the tools available to you when they help.',
  temperature: 0.7,
  topP: 0.95,
  maxTokens: 512,
  contextSize: 2048,
  threads: 4,
  gpuLayers: 0,
  agentMode: true,
  enableThinking: false,
};
