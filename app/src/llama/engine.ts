import { NativeModules, Platform } from 'react-native';
import { initLlama, releaseAllLlama } from 'llama.rn';
import type { ChatSettings, DeviceProfile } from '../types';

/**
 * Owns the llama.cpp context.
 *
 * Rules that keep this stable on a phone:
 *   1. ONE context at a time. Calling initLlama twice without releasing the
 *      first is a hard crash (SIGSEGV), not a JS exception. `loadPromise`
 *      guards against that race.
 *   2. `initLlama()` costs 2–5 s, so we cache the context and reuse it for
 *      every turn instead of reloading the model per request.
 *   3. The context lives outside the React lifecycle. Navigating away from the
 *      chat screen must not tear down inference mid-stream.
 */

type LlamaContext = Awaited<ReturnType<typeof initLlama>>;

let context: LlamaContext | null = null;
let loadPromise: Promise<LlamaContext> | null = null;
let loadedPath: string | null = null;
let loadedConfig: string | null = null;
let loadingConfig: string | null = null;

/** Native context options that require a new llama.cpp context. */
function inferenceConfig(path: string, settings: ChatSettings): string {
  const threads = Math.max(1, Math.min(settings.threads, 8));
  const gpuLayers = Platform.OS === 'ios' ? settings.gpuLayers : 0;
  return JSON.stringify([path, settings.contextSize, threads, gpuLayers]);
}

/** Fired when a model finishes loading. */
type LoadListener = (info: {
  path: string;
  desc: string;
  sizeBytes: number;
  params: number;
  gpu: boolean;
  contextSize: number;
}) => void;

const loadListeners = new Set<LoadListener>();

export function onModelLoaded(listener: LoadListener): () => void {
  loadListeners.add(listener);
  return () => loadListeners.delete(listener);
}

// ───────────────────────────── Device profile ─────────────────────────────

const DeviceMemory = (NativeModules as Record<string, any> | undefined)
  ?.DeviceMemory;

/**
 * Best-effort device capability probe.
 *
 * On Android this comes from our own `DeviceMemory` native module, which reads
 * ActivityManager.MemoryInfo — real physical RAM, not the "expanded"/virtual
 * swap number vendors advertise. Swap is disk-backed and makes inference
 * crawl, so we deliberately ignore it.
 */
export async function getDeviceProfile(): Promise<DeviceProfile> {
  if (Platform.OS === 'android' && DeviceMemory?.getInfo) {
    try {
      const info = await DeviceMemory.getInfo();
      const totalRamMb = Number(info.totalRamMb) || 0;
      const availableRamMb = Number(info.availableRamMb) || 0;
      return {
        totalRamMb,
        // Assume the OS + background apps want ~35% of RAM. This is the number
        // we compare model sizes against.
        usableRamMb: Math.max(
          0,
          Math.round(
            Math.min(availableRamMb || totalRamMb * 0.65, totalRamMb * 0.65),
          ),
        ),
        cores: Number(info.cores) || 4,
        soc: info.soc,
        hasGpu: true,
      };
    } catch {
      // fall through to the estimate
    }
  }

  // Fallback: assume a mid-range device rather than pretending to know.
  return {
    totalRamMb: 4096,
    usableRamMb: 2600,
    cores: Platform.OS === 'ios' ? 6 : 8,
    hasGpu: true,
  };
}

// ───────────────────────────── Load / unload ─────────────────────────────

export function isModelLoaded(
  path?: string,
  settings?: ChatSettings,
): boolean {
  if (!context) return false;
  if (!path) return true;
  if (loadedPath !== path) return false;
  return settings ? loadedConfig === inferenceConfig(path, settings) : true;
}

export function getContext(): LlamaContext | null {
  return context;
}

/**
 * How long a single model load may take before we give up on it.
 *
 * `initLlama` is a native call: if it never settles, every later attempt
 * returns the same pending promise and the chat sits on "thinking…" forever.
 * A timeout turns that into an error the user can see and act on.
 */
export const LOAD_TIMEOUT_MS = 120_000;

/**
 * Load (or reuse) the model at `path`.
 * Safe to call concurrently — the second caller awaits the same promise.
 */
export async function loadModel(
  path: string,
  settings: ChatSettings,
  onProgress?: (p: { loaded: number; total: number }) => void,
): Promise<LlamaContext> {
  const config = inferenceConfig(path, settings);
  if (context && loadedPath === path && loadedConfig === config) {
    return context;
  }
  if (loadPromise) {
    if (loadingConfig === config) {
      return withTimeout(loadPromise, path);
    }
    // A different model or native configuration was requested while a load
    // was running. Wait for that native call to settle, then re-enter the
    // loader; returning the old promise would silently reuse wrong settings.
    const previous = loadPromise;
    await previous.catch(() => undefined);
    return loadModel(path, settings, onProgress);
  }

  const pending = (async () => {
    if (context) {
      try {
        await context.release();
      } catch {
        // ignore — we're about to release everything anyway
      }
      context = null;
      loadedPath = null;
      loadedConfig = null;
    }

    const nThreads = Math.max(1, Math.min(settings.threads, 8));

    const ctx = await initLlama({
      model: path,
      n_ctx: settings.contextSize,
      n_threads: nThreads,
      // Android GPU backends are device-specific and can crash with
      // flash-attention. CPU-only is the safe default; users can opt in.
      n_gpu_layers: Platform.OS === 'ios' ? settings.gpuLayers : 0,
      use_mlock: true,
      use_mmap: true,
      n_batch: 256,
      use_progress_callback: !!onProgress,
      ...(onProgress ? { onProgress } : {}),
    } as Parameters<typeof initLlama>[0]);

    context = ctx;
    loadedPath = path;
    loadedConfig = config;

    loadListeners.forEach(l =>
      l({
        path,
        desc: ctx.model?.desc ?? path,
        sizeBytes: ctx.model?.size ?? 0,
        params: ctx.model?.nParams ?? 0,
        gpu: !!ctx.gpu,
        contextSize: settings.contextSize,
      }),
    );

    return ctx;
  })();

  loadingConfig = config;
  loadPromise = pending;

  // The guard is released only when the native call really settled. Clearing
  // it on a timeout would let a second `initLlama` start while the first is
  // still running, which is a hard crash rather than an exception.
  const release = () => {
    if (loadPromise === pending) {
      loadPromise = null;
      loadingConfig = null;
    }
  };
  pending.then(release, release);

  return withTimeout(pending, path);
}

/**
 * Reject with a readable error if `promise` does not settle in time.
 *
 * The underlying work is *not* cancelled — it cannot be — but the caller
 * stops waiting for it.
 */
async function withTimeout<T>(promise: Promise<T>, path: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                `Loading "${path}" timed out. The model file may be ` +
                  'corrupt — delete it and download it again.',
              ),
            ),
          LOAD_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function unloadModel(): Promise<void> {
  if (!context) {
    loadedConfig = null;
    return;
  }
  try {
    await context.release();
  } catch {
    // ignore
  }
  context = null;
  loadedPath = null;
  loadedConfig = null;
}

export async function releaseEverything(): Promise<void> {
  await unloadModel();
  try {
    await releaseAllLlama();
  } catch {
    // ignore
  }
}

export async function stopGeneration(): Promise<void> {
  if (!context) return;
  try {
    await context.stopCompletion();
  } catch {
    // ignore
  }
}
