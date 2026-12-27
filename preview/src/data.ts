/**
 * Mock data for the preview.
 *
 * The point of the preview is to show the *components* — real ones, from
 * app/src — so the data only has to be plausible. The model names are the
 * real ones from the shipped catalog.
 */
import type { ChatMessage, ModelEntry } from '../../app/src/types';

export const CONVERSATIONS = [
  { id: 'c1', title: 'Explain mmap in two sentences', updatedAt: Date.now() },
  { id: 'c2', title: 'Summarise the Rust borrow checker', updatedAt: Date.now() - 60_000 },
  { id: 'c3', title: 'Write a haiku about charging cables', updatedAt: Date.now() - 120_000 },
  { id: 'c4', title: 'What RAM does a 3B Q4_K_M need?', updatedAt: Date.now() - 240_000 },
];

export const MESSAGES: ChatMessage[] = [
  {
    id: 'u1',
    role: 'user',
    content: 'Give me three ways to speed up a React Native list.',
    createdAt: Date.now() - 60_000,
  },
  {
    id: 'a1',
    role: 'assistant',
    content: `Three, roughly in order of how much they matter:

1. **Fix the row identity.** Pass a stable \`key\` — an id from your data, not the index. React then knows which row changed instead of re-rendering the list.

2. **Take the work off the render.** Memoise the row component, and compute anything expensive outside the component body.

3. **Only render what is visible.** A \`FlatList\` already virtualises, but a long list inside a \`ScrollView\` does not.

\`\`\`tsx
const Row = React.memo(function Row({ item }: Props) {
  return <Text>{item.title}</Text>;
});
\`\`\`

The first one is the one people get wrong, and it is the one that shows up as "the whole list flickers".`,
    createdAt: Date.now() - 30_000,
    tps: 42.8,
  },
];

export const MODELS: ModelEntry[] = [
  {
    id: 'mradermacher/llama-3.2-1b-abliterated-GGUF@llama-3.2-1b-abliterated.Q4_K_M.gguf',
    name: 'Llama 3.2 1B — Abliterated',
    repo: 'mradermacher/llama-3.2-1b-abliterated-GGUF',
    file: 'llama-3.2-1b-abliterated.Q4_K_M.gguf',
    params: '1B',
    quant: 'Q4_K_M',
    family: 'Llama',
    license: 'llama3.2',
    uncensored: true,
    sizeBytes: 808_922_112,
    likes: 412,
  },
  {
    id: 'mradermacher/SmolLM2-1.7B-Instruct-abliterated-GGUF@SmolLM2-1.7B-Instruct-abliterated.Q4_K_M.gguf',
    name: 'SmolLM2 1.7B — Abliterated',
    repo: 'mradermacher/SmolLM2-1.7B-Instruct-abliterated-GGUF',
    file: 'SmolLM2-1.7B-Instruct-abliterated.Q4_K_M.gguf',
    params: '1.7B',
    quant: 'Q4_K_M',
    family: 'SmolLM2',
    license: 'apache-2.0',
    uncensored: true,
    sizeBytes: 1_130_496_512,
    likes: 268,
  },
  {
    id: 'mradermacher/Qwen3-1.7B-abliterated-GGUF@Qwen3-1.7B-abliterated.Q4_K_M.gguf',
    name: 'Qwen3 1.7B — Abliterated',
    repo: 'mradermacher/Qwen3-1.7B-abliterated-GGUF',
    file: 'Qwen3-1.7B-abliterated.Q4_K_M.gguf',
    params: '1.7B',
    quant: 'Q4_K_M',
    family: 'Qwen3',
    license: 'apache-2.0',
    uncensored: true,
    sizeBytes: 1_191_655_552,
    likes: 531,
  },
  {
    id: 'bartowski/Llama-3.2-3B-Instruct-GGUF@Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    name: 'Llama 3.2 3B Instruct',
    repo: 'bartowski/Llama-3.2-3B-Instruct-GGUF',
    file: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    params: '3B',
    quant: 'Q4_K_M',
    family: 'Llama',
    license: 'llama3.2',
    uncensored: false,
    sizeBytes: 2_018_492_160,
    likes: 1204,
  },
];

/** The models that are on the device — the only ones the sheet may list. */
export const DOWNLOADED_IDS = MODELS.map(m => m.id);
