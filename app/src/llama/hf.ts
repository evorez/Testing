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
