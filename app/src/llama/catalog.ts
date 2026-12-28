import type { ModelEntry } from '../types';

/**
 * Curated model catalog.
 *
 * This is a *starting point*, not a limit. Every repo/file pair below was
 * verified against the live HuggingFace API. Sizes are refreshed at runtime
 * so the UI always shows the true download size and a truthful RAM estimate.
 *
 * For anything not listed here, use the Discover tab — it searches the whole
 * Hub for GGUF models, or import a .gguf you already have. The app is
 * model-agnostic: it reads the real metadata out of the GGUF header, so a
 * model published today works exactly like one shipped here.
 *
 * "Uncensored" = abliterated builds: a refusal direction is projected out of
 * the weights. No new training happens; capabilities are essentially the base
 * model's. Perfectly legal for personal/local use — read the base licence
 * (Llama Community License vs Apache 2.0 vs Gemma terms) before sharing.
 */
export const CATALOG: ModelEntry[] = [
  {
    id: 'ggufvault/Qwen3.5-0.8B-GGUF@Qwen3.5-0.8B-Q4_K_M.gguf',
    name: 'Qwen 3.5 (0.8B)',
    repo: 'ggufvault/Qwen3.5-0.8B-GGUF',
    file: 'Qwen3.5-0.8B-Q4_K_M.gguf',
    params: '0.8B',
    quant: 'Q4_K_M',
    family: 'Qwen3.5',
    license: 'Apache 2.0',
    uncensored: false,
    vision: true,
    thinking: true,
    featuredRank: 1,
    sizeBytes: 625165376,
    notes: 'Small model with vision for simple conversation and fast answers.',
  },
  {
    id: 'AtomicChat/LFM3-1.7B-Uncensored-GGUF@LFM3-1.7B-Uncensored-AD-Q4_K_M.gguf',
    name: 'LFM3 1.7B Uncensored',
    repo: 'AtomicChat/LFM3-1.7B-Uncensored-GGUF',
    file: 'LFM3-1.7B-Uncensored-AD-Q4_K_M.gguf',
    params: '1.7B',
    quant: 'AD-Q4_K_M',
    family: 'LFM3',
    license: 'LFM Open License v1.0',
    uncensored: true,
    thinking: true,
    featuredRank: 2,
    sizeBytes: 1132208000,
    notes: 'LFM3 1.7B with reduced refusals. Atomic-Dynamic Q4 quantization.',
  },
  {
    id: 'unsloth/gemma-3-1b-it-GGUF@gemma-3-1b-it-Q4_K_M.gguf',
    name: 'Gemma 3 (1B)',
    repo: 'unsloth/gemma-3-1b-it-GGUF',
    file: 'gemma-3-1b-it-Q4_K_M.gguf',
    params: '1B',
    quant: 'Q4_K_M',
    family: 'Gemma 3',
    license: 'Gemma Terms of Use',
    uncensored: false,
    vision: true,
    featuredRank: 3,
    sizeBytes: 806058272,
    notes: 'A fast model with improved memory consumption. Optimized for basic dialogue tasks.',
  },
  // ─────────────────────────── Uncensored (abliterated) ───────────────────
  {
    id: 'mradermacher/llama-3.2-1b-abliterated-GGUF@llama-3.2-1b-abliterated.Q4_K_M.gguf',
    name: 'Llama 3.2 1B — Abliterated',
    repo: 'mradermacher/llama-3.2-1b-abliterated-GGUF',
    file: 'llama-3.2-1b-abliterated.Q4_K_M.gguf',
    params: '1B',
    quant: 'Q4_K_M',
    family: 'Llama',
    license: 'Llama 3.2 Community',
    uncensored: true,
    multilingual: true,
    notes:
      'Smallest uncensored build — runs on a 4 GB phone. Fast, but expect ' +
      'shallow answers.',
  },
  {
    id: 'QuantFactory/Llama-3.2-3B-Instruct-abliterated-GGUF@Llama-3.2-3B-Instruct-abliterated.Q4_K_M.gguf',
    name: 'Llama 3.2 3B — Abliterated',
    repo: 'QuantFactory/Llama-3.2-3B-Instruct-abliterated-GGUF',
    file: 'Llama-3.2-3B-Instruct-abliterated.Q4_K_M.gguf',
    params: '3B',
    quant: 'Q4_K_M',
    family: 'Llama',
    license: 'Llama 3.2 Community',
    uncensored: true,
    multilingual: true,
    notes:
      'Uncensored at 3B — the sweet spot on a 6–8 GB phone. Carries the Llama ' +
      '3.2 chat template, so tool calling works.',
  },
  {
    id: 'mradermacher/Qwen3-1.7B-abliterated-GGUF@Qwen3-1.7B-abliterated.Q4_K_M.gguf',
    name: 'Qwen3 1.7B — Abliterated',
    repo: 'mradermacher/Qwen3-1.7B-abliterated-GGUF',
    file: 'Qwen3-1.7B-abliterated.Q4_K_M.gguf',
    params: '1.7B',
    quant: 'Q4_K_M',
    family: 'Qwen3',
    license: 'Apache 2.0',
    uncensored: true,
    multilingual: true,
    notes:
      'Excellent multilingual + reasoning for its size. Good pick for Urdu and ' +
      'Hindi, and for agent-style tool use.',
  },
  {
    id: 'bartowski/huihui-ai_gemma-3-1b-it-abliterated-GGUF@huihui-ai_gemma-3-1b-it-abliterated-Q4_K_M.gguf',
    name: 'Gemma 3 1B — Abliterated',
    repo: 'bartowski/huihui-ai_gemma-3-1b-it-abliterated-GGUF',
    file: 'huihui-ai_gemma-3-1b-it-abliterated-Q4_K_M.gguf',
    params: '1B',
    quant: 'Q4_K_M',
    family: 'Gemma 3',
    license: 'Gemma Terms',
    uncensored: true,
    notes:
      'Tiny and quick. Gemma 3 handles longer context well for its size.',
  },
  {
    id: 'mradermacher/Gemma-4-E2B-it-ARA-Abliterated-i1-GGUF@Gemma-4-E2B-it-ARA-Abliterated.i1-Q4_K_M.gguf',
    name: 'Gemma 4 E2B — ARA Abliterated',
    repo: 'mradermacher/Gemma-4-E2B-it-ARA-Abliterated-i1-GGUF',
    file: 'Gemma-4-E2B-it-ARA-Abliterated.i1-Q4_K_M.gguf',
    params: 'E2B',
    quant: 'i1-Q4_K_M',
    family: 'Gemma 4',
    license: 'Apache 2.0',
    uncensored: true,
    vision: true,
    notes:
      'Uncensored and multimodal — the most capable phone-sized build. ' +
      'Honestly: on-device image input is not wired in this build yet; ' +
      'use a vision cloud model for images.',
  },
  {
    id: 'mradermacher/SmolLM2-1.7B-Instruct-abliterated-GGUF@SmolLM2-1.7B-Instruct-abliterated.Q4_K_M.gguf',
    name: 'SmolLM2 1.7B — Abliterated',
    repo: 'mradermacher/SmolLM2-1.7B-Instruct-abliterated-GGUF',
    file: 'SmolLM2-1.7B-Instruct-abliterated.Q4_K_M.gguf',
    params: '1.7B',
    quant: 'Q4_K_M',
    family: 'SmolLM2',
    license: 'Apache 2.0',
    uncensored: true,
    notes:
      'Small, fast and fully uncensored. English-focused — not the pick for ' +
      'Urdu or Hindi.',
  },

  // ───────────────────────────── Standard builds ─────────────────────────────
  {
    id: 'bartowski/Llama-3.2-3B-Instruct-GGUF@Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    name: 'Llama 3.2 3B Instruct',
    repo: 'bartowski/Llama-3.2-3B-Instruct-GGUF',
    file: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    params: '3B',
    quant: 'Q4_K_M',
    family: 'Llama',
    license: 'Llama 3.2 Community',
    uncensored: false,
    multilingual: true,
    notes: 'Best all-round pick for a 6–8 GB phone. Solid chat, decent code.',
  },
  {
    id: 'bartowski/Llama-3.2-3B-Instruct-GGUF@Llama-3.2-3B-Instruct-IQ4_XS.gguf',
    name: 'Llama 3.2 3B (IQ4_XS)',
    repo: 'bartowski/Llama-3.2-3B-Instruct-GGUF',
    file: 'Llama-3.2-3B-Instruct-IQ4_XS.gguf',
    params: '3B',
    quant: 'IQ4_XS',
    family: 'Llama',
    license: 'Llama 3.2 Community',
    uncensored: false,
    multilingual: true,
    notes: 'Smaller and slightly faster than Q4_K_M — try this if RAM is tight.',
  },
  {
    id: 'LiquidAI/LFM2.5-1.2B-Instruct-GGUF@LFM2.5-1.2B-Instruct-Q4_K_M.gguf',
    name: 'LFM2.5 1.2B Instruct',
    repo: 'LiquidAI/LFM2.5-1.2B-Instruct-GGUF',
    file: 'LFM2.5-1.2B-Instruct-Q4_K_M.gguf',
    params: '1.2B',
    quant: 'Q4_K_M',
    family: 'LFM2.5',
    license: 'LFM Open Licence v1.0',
    uncensored: false,
    multilingual: true,
    notes:
      "Built for edge devices — fast on phones. Official publisher's own " +
      'GGUF build.',
  },
  {
    id: 'unsloth/gemma-4-E2B-it-GGUF@gemma-4-E2B-it-Q4_K_M.gguf',
    name: 'Gemma 4 E2B it',
    repo: 'unsloth/gemma-4-E2B-it-GGUF',
    file: 'gemma-4-E2B-it-Q4_K_M.gguf',
    params: 'E2B',
    quant: 'Q4_K_M',
    family: 'Gemma 4',
    license: 'Apache 2.0',
    uncensored: false,
    vision: true,
    companionFile: 'mmproj-F16.gguf',
    notes:
      'Small and multimodal. Ships with an mmproj projector file. ' +
      'Honestly: this build cannot load the projector yet, so image ' +
      'input on-device is not wired — use a vision cloud model.',
  },
  {
    id: '1bit-MONSTER/granite-4.1-3b-GGUF@granite-4.1-3b-Q4_K_M.gguf',
    name: 'Granite 4.1 3B',
    repo: '1bit-MONSTER/granite-4.1-3b-GGUF',
    file: 'granite-4.1-3b-Q4_K_M.gguf',
    params: '3B',
    quant: 'Q4_K_M',
    family: 'Granite 4.1',
    license: 'Apache 2.0',
    uncensored: false,
    notes: 'IBM’s enterprise-minded small model. Strong at grounded reasoning.',
  },
];

/** The families represented in the catalog, for the filter UI. */
export const CATALOG_FAMILIES = Array.from(
  new Set(CATALOG.map(m => m.family)),
).sort();

export function findModel(id: string): ModelEntry | undefined {
  return CATALOG.find(m => m.id === id);
}
