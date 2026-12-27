/**
 * Minimal HuggingFace Hub client.
 *
 * We deliberately avoid the `huggingface_hub` npm package: it pulls in a lot of
 * Node-specific code that doesn't behave on React Native. The Hub exposes a
 * plain JSON API and plain HTTPS downloads, which is all we need.
 *
 *   GET  https://huggingface.co/api/models/{repo}/tree/main
 *        -> [{ path, size, ... }]  (exact byte sizes)
 *
 *   GET  https://huggingface.co/{repo}/resolve/main/{file}
 *        -> the raw GGUF (302 to a CDN)
 */

export type HfFile = {
  path: string;
  size: number;
  type: string;
  lfs?: { oid: string; size: number; pointerSize: number };
};

const API_BASE = 'https://huggingface.co';

export function hfResolveUrl(repo: string, file: string): string {
  const encodedFile = file.split('/').map(encodeURIComponent).join('/');
  return `${API_BASE}/${repo}/resolve/main/${encodedFile}`;
}

export function hfRepoUrl(repo: string): string {
  return `${API_BASE}/${repo}`;
}

/**
 * List files in a repo with their real byte sizes.
 * Throws a readable error when the repo is missing or the network is down.
 */
export async function listRepoFiles(repo: string): Promise<HfFile[]> {
  const url = `${API_BASE}/api/models/${repo}/tree/main?recursive=1`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `HuggingFace returned ${res.status} for "${repo}". ` +
        (res.status === 404
          ? 'Repo not found or gated — check the name.'
          : 'Network problem? Check your connection.'),
    );
  }
  const json = (await res.json()) as HfFile[];
  return Array.isArray(json) ? json : [];
}

/** Look up the exact byte size of one file in a repo. */
export async function getFileSize(
  repo: string,
  file: string,
): Promise<number | undefined> {
  const files = await listRepoFiles(repo);
  const hit = files.find(f => f.path === file);
  return hit?.size;
}

/**
 * HEAD a file to see the real download size when the API is unavailable.
 * Falls back gracefully — HuggingFace redirects to a CDN.
 */
export async function probeRemoteSize(
  repo: string,
  file: string,
): Promise<number | undefined> {
  try {
    const res = await fetch(hfResolveUrl(repo, file), { method: 'HEAD' });
    const len = res.headers.get('content-length');
    const value = len ? Number(len) : NaN;
    return Number.isFinite(value) && value > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

// ───────────────────────────── discovery ─────────────────────────────

export type HfModel = {
  id: string;
  downloads: number;
  likes: number;
  tags: string[];
  pipelineTag?: string;
  license?: string;
};

/**
 * Search the Hub for any GGUF model.
 *
 * This is what makes the app model-agnostic: instead of shipping a frozen
 * catalog, the user can search for *anything* on HuggingFace — including
 * abliterated builds published yesterday that this app has never heard of.
 */
export async function searchModels(
  query: string,
  options?: {
    /** Restrict to repos tagged as GGUF. Defaults to true. */
    ggufOnly?: boolean;
    limit?: number;
    sort?: 'downloads' | 'likes' | 'createdAt';
  },
): Promise<HfModel[]> {
  const {
    ggufOnly = true,
    limit = 40,
    sort = 'downloads',
  } = options ?? {};

  const params = new URLSearchParams();
  params.set('search', query);
  params.set('limit', String(limit));
  if (ggufOnly) params.set('filter', 'gguf');
  if (sort === 'downloads') {
    params.set('sort', 'downloads');
    params.set('direction', '-1');
  } else if (sort === 'likes') {
    params.set('sort', 'likes');
    params.set('direction', '-1');
  } else {
    params.set('sort', 'createdAt');
    params.set('direction', '-1');
  }

  const res = await fetch(`${API_BASE}/api/models?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`HuggingFace search failed (HTTP ${res.status})`);
  }
  const json = (await res.json()) as HfModel[];
  return Array.isArray(json) ? json : [];
}

/** True when the repo's tags say the weights have had refusals removed. */
export function isUncensoredRepo(model: HfModel): boolean {
  return model.tags.some(tag =>
    /^(uncensored|abliterated|heretic|decensored|unfiltered)$/i.test(tag),
  );
}

/** The licence tag, if the repo declares one. */
export function licenseOf(model: HfModel): string | undefined {
  const tag = model.tags.find(t => t.startsWith('license:'));
  return tag ? tag.slice('license:'.length) : undefined;
}

/**
 * Pick the GGUF files inside a repo that are worth putting on a phone.
 *
 * We prefer Q4_K_M / IQ4_XS (the size-vs-quality sweet spot) and skip the
 * F16/F32 originals, which are 2–4× larger for no gain on a phone.
 */
export function pickPhoneFriendlyFiles(files: HfFile[]): HfFile[] {
  const ggufs = files.filter(f => f.path.toLowerCase().endsWith('.gguf'));

  const good = ggufs.filter(f => {
    const name = f.path.toLowerCase();
    if (name.includes('mmproj')) return false; // projector, handled separately
    if (/-(f32|f16|bf16)\.gguf$/.test(name)) return false;
    if (name.includes('q8_0')) return false; // too big for a phone
    return true;
  });

  const preferred = good.filter(f => {
    const name = f.path.toLowerCase();
    return (
      name.includes('q4_k_m') ||
      name.includes('iq4_xs') ||
      name.includes('q4_k_s') ||
      name.includes('q4_0')
    );
  });

  return (preferred.length ? preferred : good).sort((a, b) => a.size - b.size);
}

/** The multimodal projector file, if the repo ships one. */
export function findMmprojFile(files: HfFile[]): HfFile | undefined {
  return files.find(f => f.path.toLowerCase().includes('mmproj'));
}

