import { NativeModules, Platform } from 'react-native';
import { initLlama, releaseAllLlama } from 'llama.rn';
import type { ChatSettings, DeviceProfile } from '../types';

/**
 * Owns the llama.cpp context.
 *
 * Rules that keep this stable on a phone:
 *   1. ONE context at a time. Calling initLlama twice without releasing the
 *      first is a hard crash (SIGSEGV), not a JS exception. The native
 *      operation queue guards that race.
 *   2. `initLlama()` costs 2–5 s, so we cache the context and reuse it for
 *      every turn instead of reloading the model per request.
 *   3. The context lives outside the React lifecycle. Navigating away from the
 *      chat screen must not tear down inference mid-stream.
 */

type LlamaContext = Awaited<ReturnType<typeof initLlama>>;

let context: LlamaContext | null = null;
let loadedPath: string | null = null;
let loadedConfig: string | null = null;

// Native init and release must never overlap. Every load/unload operation is
// appended to this queue; identical pending loads share one request instead
// of starting duplicate native contexts.
let operationTail: Promise<void> = Promise.resolve();
let pendingOperations = 0;
const pendingLoads = new Map<string, Promise<LlamaContext>>();

function enqueueNativeOperation<T>(work: () => Promise<T>): Promise<T> {
  pendingOperations += 1;
  let result: Promise<T>;
  if (pendingOperations === 1) {
    // Start an idle native operation immediately. Besides avoiding needless
    // latency, this preserves the existing loadModel call semantics.
    try {
      result = Promise.resolve(work());
    } catch (error) {
      result = Promise.reject(error);
    }
  } else {
    result = operationTail.then(work);
  }
  operationTail = result.then(
    () => {
      pendingOperations -= 1;
    },
    () => {
      pendingOperations -= 1;
    },
  );
  return result;
}

/** Native context options that require a new llama.cpp context. */
function inferenceConfig(path: string, settings: ChatSettings): string {
  // Keep the requested values in the key, not only their clamped/platform
  // effective values. A preference change must never silently reuse a context
  // built for a different settings snapshot (notably on CPU-only Android).
  return JSON.stringify([
    path,
    settings.contextSize,
    settings.threads,
    settings.gpuLayers,
  ]);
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
  if (pendingOperations > 0 || !context) return false;
  if (!path) return true;
  if (loadedPath !== path) return false;
  return settings ? loadedConfig === inferenceConfig(path, settings) : true;
}

export function getContext(): LlamaContext | null {
  // A queued replacement or unload may release the current context next.
  // Do not hand it to a chat turn during that transition.
  return pendingOperations === 0 ? context : null;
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
 *
 * Calls with the same configuration share a request. Different configurations
 * are queued behind the current native operation, so a late result can never
 * start a second initLlama or be returned as though it used the new settings.
 */
export function loadModel(
  path: string,
  settings: ChatSettings,
  onProgress?: (p: { loaded: number; total: number }) => void,
): Promise<LlamaContext> {
  const config = inferenceConfig(path, settings);
  if (
    pendingOperations === 0 &&
    context &&
    loadedPath === path &&
    loadedConfig === config
  ) {
    return Promise.resolve(context);
  }

  const existing = pendingLoads.get(config);
  if (existing) return withTimeout(existing, path);

  const request = enqueueNativeOperation(async () => {
    // Another queued request may have loaded this exact configuration. Reuse
    // it only inside the serialized operation, never during a transition.
    if (context && loadedPath === path && loadedConfig === config) {
      return context;
    }

    if (context) {
      const previous = context;
      context = null;
      loadedPath = null;
      loadedConfig = null;
      try {
        await previous.release();
      } catch {
        // The native context is being replaced; a release failure must not
        // leave two contexts alive or prevent the next load from running.
      }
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
  });

  pendingLoads.set(config, request);
  const clear = () => {
    if (pendingLoads.get(config) === request) pendingLoads.delete(config);
  };
  request.then(clear, clear);

  // A timeout only stops the caller waiting. The operation remains in the
  // queue until native settles, so a retry cannot overlap the native call.
  return withTimeout(request, path);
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

async function releaseCurrentContext(): Promise<void> {
  const current = context;
  context = null;
  loadedPath = null;
  loadedConfig = null;
  if (!current) return;
  try {
    await current.release();
  } catch {
    // Unload is best-effort at the native boundary; the JS reference is
    // already cleared so no caller can reuse this context.
  }
}

export function unloadModel(): Promise<void> {
  // A load requested before this unload may finish first, but a new load
  // requested after it must queue behind the unload rather than join it.
  pendingLoads.clear();
  return enqueueNativeOperation(releaseCurrentContext);
}

export function releaseEverything(): Promise<void> {
  pendingLoads.clear();
  return enqueueNativeOperation(async () => {
    await releaseCurrentContext();
    try {
      await releaseAllLlama();
    } catch {
      // ignore
    }
  });
}

export async function stopGeneration(): Promise<void> {
  // stopCompletion is the cooperative cancellation operation for an active
  // generation. It must not be suppressed merely because another native
  // load/unload operation is queued: that would leave the user's Stop button
  // inert during a long generation. The native call remains best effort; a
  // released context can reject and is intentionally ignored here.
  const target = context;
  if (!target) return;
  try {
    await target.stopCompletion();
  } catch {
    // ignore
  }
}
