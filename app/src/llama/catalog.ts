import type { ModelEntry } from '../types';

/**
 * Curated model catalog.
 *
 * Every repo/file pair below was verified against the live HuggingFace API.
 * Sizes are filled in at runtime from the API (see `hf.ts`) so the UI always
 * shows the true download size and a truthful RAM estimate before the user
 * commits to a multi-hundred-megabyte download.
 *
 * "Uncensored" = abliterated builds: a refusal direction is projected out of
 * the weights. No new training happens; capabilities are essentially the base
 * model's. Perfectly legal for personal/local use — just read the base
 * license (Llama Community License vs Apache 2.0) before redistributing.
 */
export const CATALOG: ModelEntry[] = [
  // ─────────────────────────── Stock models ───────────────────────────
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
    name: 'Llama 3.2 3B Instruct (IQ4_XS)',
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
    id: 'unsloth/gemma-4-E2B-it-GGUF@gemma-4-E2B-it-Q4_K_M.gguf',
    name: 'Gemma 4 E2B it',
    repo: 'unsloth/gemma-4-E2B-it-GGUF',
    file: 'gemma-4-E2B-it-Q4_K_M.gguf',
    params: 'E2B',
    quant: 'Q4_K_M',
    family: 'Gemma',
    license: 'Apache 2.0',
    uncensored: false,
    vision: true,
    companionFile: 'mmproj-F16.gguf',
    notes:
      'Small + multimodal. Add the mmproj file to unlock image input on phones ' +
      'that have RAM to spare.',
  },

  // ─────────────────────── Uncensored (abliterated) ───────────────────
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
      'Smallest uncensored pick — runs on a 4 GB phone. Fast, but expect shallow ' +
      'answers.',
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
      'Uncensored at 3B — the sweet spot on a 6–8 GB phone. Runs the Llama 3.2 ' +
      'chat template, so tool calling works.',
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
      'Excellent multilingual + reasoning for its size. Good pick for Urdu/Hindi ' +
      'and for agent-style tool use.',
  },
  {
    id: 'mradermacher/Gemma-4-E2B-it-ARA-Abliterated-i1-GGUF@Gemma-4-E2B-it-ARA-Abliterated.i1-Q4_K_M.gguf',
    name: 'Gemma 4 E2B — ARA Abliterated',
    repo: 'mradermacher/Gemma-4-E2B-it-ARA-Abliterated-i1-GGUF',
    file: 'Gemma-4-E2B-it-ARA-Abliterated.i1-Q4_K_M.gguf',
    params: 'E2B',
    quant: 'i1-Q4_K_M',
    family: 'Gemma',
    license: 'Apache 2.0',
    uncensored: true,
    vision: true,
    notes: 'Uncensored + vision-capable. The most "capable" phone-sized build.',
  },
];

export function findModel(id: string): ModelEntry | undefined {
  return CATALOG.find(m => m.id === id);
}
