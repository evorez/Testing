/**
 * Turning the HuggingFace Hub into a model catalogue.
 *
 * The Models screen used to have two halves: a curated list of builds we
 * shipped with, and a Discover tab where you had to type something before
 * the Hub would show you anything. That was a dead end for the person who
 * just wanted the good models — and the "no search required" rule is the
 * whole point of the unified screen.
 *
 * So the catalogue is now built the other way round: the Hub's own
 * most-liked GGUF repositories are the list, and the curated builds are
 * folded into it, keeping the notes and the exact file we verified.
 *
 * This module holds the pure parts — naming, quant labels, family labels
 * and the merge — so they can be tested without a network.
 */

import { CATALOG } from './catalog';
import {
  findMmprojFile,
  isUncensoredRepo,
  licenseOf,
  listRepoFiles,
  pickPhoneFriendlyFiles,
  siblingFiles,
  topGgufModels,
  type HfModel,
} from './hf';
import type { ModelEntry } from '../types';

/** How many repositories the screen syncs on entry. */
export const DISCOVERY_LIMIT = 20;

/**
 * One repository the Hub offered us, with the file we would download from
 * it.
 */
export type Discovery = {
  repo: string;
  likes: number;
  downloads: number;
  license?: string;
  uncensored: boolean;
  /** The GGUF we would fetch. Resolved from the listing or the file tree. */
  file?: string;
  sizeBytes?: number;
  /** The vision projector, when the repo ships one. */
  mmproj?: string;
  /** Trusted SHA-256 of `file` when the Hub reported one. */
  sha256?: string;
};

/** Reads a repository out of the Hub's listing. */
export function discoveryFromRepo(repo: HfModel): Discovery {
  const files = siblingFiles(repo.siblings);
  const chosen = pickPhoneFriendlyFiles(files)[0];
  const mmproj = findMmprojFile(files);

  return {
    repo: repo.id,
    likes: repo.likes ?? 0,
    downloads: repo.downloads ?? 0,
    license: licenseOf(repo),
    uncensored: isUncensoredRepo(repo),
    file: chosen?.path,
    sizeBytes: chosen?.size || undefined,
    sha256: chosen?.hash,
    mmproj: mmproj?.path,
  };
}

/**
 * The name to show for a repository.
 *
 * HuggingFace repos are named after the model, so `…/Llama-3.2-3B-Instruct-GGUF`
 * is really "Llama 3.2 3B Instruct" with a packaging suffix. Dropping the
 * suffix and turning the dashes into spaces gives the same name the
 * curated list uses.
 */
export function nameForRepo(repo: string): string {
  const tail = repo.split('/').pop() ?? repo;
  const cleaned = tail
    .replace(/-?GGUF$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return cleaned || tail;
}

/** The quantisation a file name asks for, in the spelling we use. */
export function quantForFile(file: string): string {
  const name = file.toLowerCase();
  const known = [
    'iq4_xs',
    'q4_k_m',
    'q4_k_s',
    'q5_k_m',
    'q6_k',
    'q8_0',
    'q3_k_m',
    'q2_k',
    'f16',
    'bf16',
  ];
  for (const q of known) {
    if (name.includes(q)) return q.toUpperCase();
  }
  return 'GGUF';
}

/**
 * The model family a repository belongs to.
 *
 * The curated list names its families ("Llama", "Qwen3", "Gemma 3"); a
 * repository does not. Reading it off the repo name is good enough for a
 * line of metadata, and it keeps the list sortable by family.
 */
export function familyForRepo(repo: string): string {
  const tail = (repo.split('/').pop() ?? repo).toLowerCase();
  const families: Array<[RegExp, string]> = [
    [/llama/, 'Llama'],
    [/qwen/, 'Qwen'],
    [/gemma/, 'Gemma'],
    [/mistral/, 'Mistral'],
    [/mixtral/, 'Mixtral'],
    [/phi/, 'Phi'],
    [/smol/, 'SmolLM'],
    [/tinyllama/, 'TinyLlama'],
    [/granite/, 'Granite'],
    [/olmo/, 'Olmo'],
    [/exaone/, 'EXAONE'],
    [/lfm/, 'LFM'],
    [/deepseek/, 'DeepSeek'],
    [/falcon/, 'Falcon'],
  ];
  for (const [pattern, name] of families) {
    if (pattern.test(tail)) return name;
  }
  return 'Custom';
}

/** The catalogue entry a repository becomes. */
export function discoveryToEntry(d: Discovery): ModelEntry {
  const file = d.file ?? '';
  return {
    id: `${d.repo}@${file}`,
    name: nameForRepo(d.repo),
    repo: d.repo,
    file,
    params: '',
    quant: file ? quantForFile(file) : 'GGUF',
    family: familyForRepo(d.repo),
    license: d.license ?? 'unknown',
    uncensored: d.uncensored,
    sizeBytes: d.sizeBytes,
    ...(d.sha256 ? { sha256: d.sha256 } : {}),
    likes: d.likes,
    downloads: d.downloads,
    ...(d.mmproj ? { companionFile: d.mmproj, vision: true } : {}),
  };
}

/**
 * Merges the curated catalogue into the synced discoveries.
 *
 * The curated builds keep their notes, their verified file and their
 * parameter labels; they gain the likes and the download count the Hub
 * reports. A repository the catalogue does not mention is added as it
 * came.
 *
 * @param discoveries what the Hub offered
 * @param sizes       the real byte size of each curated model, by id
 */
export function mergeCatalog(
  discoveries: Discovery[],
  sizes: Record<string, number> = {},
): ModelEntry[] {
  const items: ModelEntry[] = CATALOG.map(model => ({
    ...model,
    sizeBytes: sizes[model.id] ?? model.sizeBytes,
  }));

  for (const d of discoveries) {
    // A repository the catalogue already covers keeps the catalogue's file
    // — the curated choice is the one we verified — and only lends its
    // popularity to it.
    const curated = items.filter(item => item.repo === d.repo);
    if (curated.length) {
      for (const item of curated) {
        item.likes = d.likes;
        item.downloads = d.downloads;
      }
      continue;
    }
    items.push(discoveryToEntry(d));
  }

  return items;
}

/**
 * The sizes resolved earlier in this session.
 *
 * The Hub's listing is one request for everything; the file tree is one
 * request per repository. So the tree is only asked for what is actually
 * missing — but a repository that was answered once does not need to be
 * asked again when the section is opened a second time.
 */
const resolvedSizes = new Map<
  string,
  { file: string; sizeBytes: number; sha256?: string }
>();

/** What is already known about a repository's file and size. */
export function knownSize(
  repo: string,
): { file: string; sizeBytes: number; sha256?: string } | undefined {
  return resolvedSizes.get(repo);
}

/**
 * Fills in the file and the size for the repositories whose listing did
 * not carry them.
 *
 * The Hub's listing is one request for everything; the file tree is one
 * request per repository. So the tree is only asked for what is actually
 * missing, a few at a time, and the cards update as the answers arrive.
 *
 * @param discoveries the repositories to complete
 * @param onResolved  called with each repository that was completed
 */
export async function resolveMissingSizes(
  discoveries: Discovery[],
  onResolved: (
    repo: string,
    file: string,
    sizeBytes: number,
    sha256?: string,
  ) => void,
  concurrency = 4,
): Promise<void> {
  const pending: Discovery[] = [];

  for (const d of discoveries) {
    const known = resolvedSizes.get(d.repo);
    if (known) {
      // Already answered — hand the answer straight back.
      onResolved(d.repo, known.file, known.sizeBytes, known.sha256);
      continue;
    }
    if (!d.file || !d.sizeBytes) pending.push(d);
  }

  let cursor = 0;

  const worker = async () => {
    while (cursor < pending.length) {
      const item = pending[cursor++];
      try {
        const files = await listRepoFiles(item.repo);
        const chosen = pickPhoneFriendlyFiles(files)[0];
        if (chosen?.path && chosen.size) {
          resolvedSizes.set(item.repo, {
            file: chosen.path,
            sizeBytes: chosen.size,
            sha256: chosen.hash,
          });
          onResolved(item.repo, chosen.path, chosen.size, chosen.hash);
        }
      } catch {
        // Offline, or the repository moved. The card keeps its "—".
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, pending.length) }, worker),
  );
}

/** Fetches the Hub's most-liked GGUF repositories. */
export async function syncDiscoveries(
  limit = DISCOVERY_LIMIT,
): Promise<Discovery[]> {
  const repos = await topGgufModels(limit);
  return repos.map(discoveryFromRepo);
}
