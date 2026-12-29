import { NativeEventEmitter, NativeModules } from 'react-native';
import type { ValidatorUpdate } from './downloadTypes';

export const NATIVE_DOWNLOAD_EVENT = 'EvorezDownloadEvent';

export type NativeDownloadResult = {
  statusCode: number;
  bytesWritten: number;
  body?: string;
};

export type NativeDownloadCallbacks = {
  onBegin?: (total: number, received?: number) => void;
  onProgress?: (received: number, total: number) => void;
  onPause?: (received: number, total: number) => void;
  onResume?: () => void;
  onValidator?: (validator: ValidatorUpdate) => void;
};

export type NativeDownloadHandle = {
  jobId: number;
  promise: Promise<NativeDownloadResult>;
  pause: () => void;
  resume: () => void;
  cancel: () => void;
  setMaxBytesPerSecond: (maxBytesPerSecond: number) => void;
};

type NativeModule = {
  start: (
    url: string,
    toFile: string,
    headers: object,
    maxBytesPerSecond: number,
  ) => number;
  pause: (jobId: number) => void;
  resume: (jobId: number) => void;
  cancel: (jobId: number) => void;
  setSpeedLimit?: (jobId: number, maxBytesPerSecond: number) => void;
};

type NativeDownloadEvent = {
  jobId?: number;
  type?: string;
  statusCode?: number;
  bytesWritten?: number;
  contentLength?: number;
  body?: string;
  error?: string;
  etag?: string;
  lastModified?: string;
};

/**
 * Start the app's resumable downloader when the native bridge is present.
 * Returns undefined for the RNFS fallback used by older binaries and tests.
 *
 * Native modules are allowed to emit `begin` from another thread before the
 * synchronous `start` method returns. Those events are buffered until the job
 * id is known; otherwise a fast download can lose its first progress events.
 */
export function startNativeDownload(
  url: string,
  toFile: string,
  headers: Record<string, string> = {},
  maxBytesPerSecond = 0,
  callbacks: NativeDownloadCallbacks = {},
): NativeDownloadHandle | undefined {
  const native = NativeModules['EvorezDownloads'] as NativeModule | undefined;
  if (!native || typeof native.start !== 'function') return undefined;

  const emitter = new NativeEventEmitter(native as any);
  let jobId = 0;
  let starting = true;
  let settled = false;
  let paused = false;
  let cancelRequested = false;
  let pendingAction: 'pause' | 'resume' | 'cancel' | undefined;
  const pendingEvents: NativeDownloadEvent[] = [];
  let resolvePromise!: (result: NativeDownloadResult) => void;
  let rejectPromise!: (reason: Error) => void;
  let subscription: { remove: () => void } | undefined;

  const promise = new Promise<NativeDownloadResult>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });

  const finish = (event: NativeDownloadEvent) => {
    if (settled) return;
    settled = true;
    subscription?.remove();
    switch (event.type) {
      case 'done':
        resolvePromise({
          statusCode: Number(event.statusCode) || 0,
          bytesWritten: Number(event.bytesWritten) || 0,
          body: event.body ? String(event.body) : undefined,
        });
        break;
      case 'cancelled':
        rejectPromise(new Error('Download cancelled'));
        break;
      case 'failed':
        rejectPromise(
          new Error(String(event.error ?? 'Download failed')),
        );
        break;
    }
  };

  const dispatch = (event: NativeDownloadEvent) => {
    if (settled) return;
    switch (event.type) {
      case 'begin': {
        const wasPaused = paused;
        paused = false;
        callbacks.onBegin?.(
          Number(event.contentLength) || 0,
          Number(event.bytesWritten) || 0,
        );
        callbacks.onValidator?.(
          event.etag || event.lastModified
            ? {
                ...(event.etag ? { etag: String(event.etag) } : {}),
                ...(event.lastModified
                  ? { lastModified: String(event.lastModified) }
                  : {}),
              }
            : undefined,
        );
        if (wasPaused) callbacks.onResume?.();
        break;
      }
      case 'progress':
        // A paused event is the native acknowledgement. Do not let an
        // already queued progress event make the UI look active again.
        if (!paused) {
          callbacks.onProgress?.(
            Number(event.bytesWritten) || 0,
            Number(event.contentLength) || 0,
          );
        }
        break;
      case 'paused':
        paused = true;
        callbacks.onPause?.(
          Number(event.bytesWritten) || 0,
          Number(event.contentLength) || 0,
        );
        break;
      case 'done':
      case 'cancelled':
      case 'failed':
        finish(event);
        break;
    }
  };

  subscription = emitter.addListener(
    NATIVE_DOWNLOAD_EVENT,
    (event: NativeDownloadEvent) => {
      if (!event || settled) return;
      const eventJobId = Number(event.jobId) || 0;
      if (starting || !jobId) {
        // The native id is always present, even when it arrives before the
        // synchronous start call has returned to JavaScript.
        if (eventJobId > 0) pendingEvents.push(event);
        return;
      }
      if (eventJobId !== jobId) return;
      dispatch(event);
    },
  );

  const request = (action: 'pause' | 'resume' | 'cancel') => {
    if (settled || (action !== 'cancel' && cancelRequested)) return;
    if (starting || !jobId) {
      pendingAction = action;
      if (action === 'cancel') cancelRequested = true;
      return;
    }
    if (action === 'pause') native.pause(jobId);
    else if (action === 'resume') native.resume(jobId);
    else native.cancel(jobId);
  };

  const handle: NativeDownloadHandle = {
    jobId: 0,
    promise,
    pause: () => request('pause'),
    resume: () => request('resume'),
    cancel: () => {
      cancelRequested = true;
      request('cancel');
    },
    setMaxBytesPerSecond: (maxBytesPerSecond: number) => {
      if (jobId && native.setSpeedLimit) {
        native.setSpeedLimit(jobId, maxBytesPerSecond);
      }
    },
  };

  try {
    jobId = Number(
      native.start(url, toFile, headers, maxBytesPerSecond),
    ) || 0;
    handle.jobId = jobId;
    starting = false;

    if (!jobId) {
      settled = true;
      subscription.remove();
      rejectPromise(new Error('The native downloader did not start.'));
      return handle;
    }

    // Deliver events that raced with start before applying a requested
    // action. In particular, a queued `paused` event must be visible before
    // a resume request is sent to native code.
    const queued = pendingEvents.splice(0);
    queued.forEach(event => {
      // Another download can emit while this synchronous start is on the
      // stack. Only replay events for the id returned by this start call.
      if ((Number(event.jobId) || 0) === jobId) dispatch(event);
    });

    if (!settled) {
      const action = cancelRequested ? 'cancel' : pendingAction;
      pendingAction = undefined;
      if (action === 'pause') native.pause(jobId);
      else if (action === 'resume') native.resume(jobId);
      else if (action === 'cancel') native.cancel(jobId);
    }
  } catch (error) {
    settled = true;
    subscription.remove();
    rejectPromise(error instanceof Error ? error : new Error(String(error)));
  }

  return handle;
}
