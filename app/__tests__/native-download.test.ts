import { DeviceEventEmitter, NativeModules } from 'react-native';
import {
  NATIVE_DOWNLOAD_EVENT,
  startNativeDownload,
} from '../src/llama/nativeDownload';

describe('resumable native download adapter', () => {
  const original = NativeModules['EvorezDownloads'];

  beforeEach(() => {
    NativeModules['EvorezDownloads'] = {
      start: jest.fn(() => 42),
      pause: jest.fn(),
      resume: jest.fn(),
      cancel: jest.fn(),
      setSpeedLimit: jest.fn(),
      addListener: jest.fn(),
      removeListeners: jest.fn(),
    };
  });

  afterEach(() => {
    NativeModules['EvorezDownloads'] = original;
  });

  function emit(event: object) {
    DeviceEventEmitter.emit(NATIVE_DOWNLOAD_EVENT, event);
  }

  it('keeps the promise pending across pause and resumes the same job', async () => {
    const onPause = jest.fn();
    const onResume = jest.fn();
    const onProgress = jest.fn();
    const handle = startNativeDownload('https://example.test/model', '/tmp/model.part', {}, 0, {
      onPause,
      onResume,
      onProgress,
    })!;

    emit({ jobId: 42, type: 'progress', bytesWritten: 100, contentLength: 1000 });
    expect(onProgress).toHaveBeenCalledWith(100, 1000);

    let settled = false;
    void handle.promise.finally(() => {
      settled = true;
    });
    emit({ jobId: 42, type: 'paused', bytesWritten: 100 });
    await Promise.resolve();
    expect(onPause).toHaveBeenCalled();
    expect(settled).toBe(false);

    handle.resume();
    expect(NativeModules['EvorezDownloads'].resume).toHaveBeenCalledWith(42);
    emit({ jobId: 42, type: 'begin', contentLength: 1000 });
    expect(onResume).toHaveBeenCalled();

    emit({ jobId: 42, type: 'done', statusCode: 206, bytesWritten: 1000 });
    await expect(handle.promise).resolves.toEqual({
      statusCode: 206,
      bytesWritten: 1000,
      body: undefined,
    });
  });

  it('buffers events emitted synchronously by native start', async () => {
    const onBegin = jest.fn();
    const onProgress = jest.fn();
    NativeModules['EvorezDownloads'].start.mockImplementation(() => {
      emit({ jobId: 42, type: 'begin', contentLength: 1000, bytesWritten: 0 });
      emit({ jobId: 42, type: 'progress', bytesWritten: 100, contentLength: 1000 });
      return 42;
    });

    const handle = startNativeDownload('https://example.test/model', '/tmp/model.part', {}, 0, {
      onBegin,
      onProgress,
    })!;

    expect(onBegin).toHaveBeenCalledWith(1000, 0);
    expect(onProgress).toHaveBeenCalledWith(100, 1000);
    emit({ jobId: 42, type: 'done', statusCode: 200, bytesWritten: 100 });
    await expect(handle.promise).resolves.toBeDefined();
  });

  it('drops other jobs events buffered during native start', async () => {
    const onProgress = jest.fn();
    NativeModules['EvorezDownloads'].start.mockImplementation(() => {
      emit({ jobId: 41, type: 'progress', bytesWritten: 999, contentLength: 1000 });
      emit({ jobId: 42, type: 'progress', bytesWritten: 100, contentLength: 1000 });
      return 42;
    });

    const handle = startNativeDownload('https://example.test/model', '/tmp/model.part', {}, 0, {
      onProgress,
    })!;

    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith(100, 1000);
    emit({ jobId: 42, type: 'done', statusCode: 200, bytesWritten: 100 });
    await expect(handle.promise).resolves.toBeDefined();
  });

  it('forwards response validators for persistent conditional retries', () => {
    const onValidator = jest.fn();
    startNativeDownload(
      'https://example.test/model',
      '/tmp/model.part',
      { 'If-Range': '"version-1"' },
      0,
      { onValidator },
    );

    emit({
      jobId: 42,
      type: 'begin',
      contentLength: 1000,
      bytesWritten: 0,
      etag: '"version-1"',
      lastModified: 'yesterday',
    });

    expect(NativeModules['EvorezDownloads'].start).toHaveBeenCalledWith(
      'https://example.test/model',
      '/tmp/model.part',
      { 'If-Range': '"version-1"' },
      0,
    );
    expect(onValidator).toHaveBeenCalledWith({
      etag: '"version-1"',
      lastModified: 'yesterday',
    });
  });

  it('clears a saved validator when a response has none', () => {
    const onValidator = jest.fn();
    startNativeDownload('https://example.test/model', '/tmp/model.part', {}, 0, {
      onValidator,
    });

    emit({ jobId: 42, type: 'begin', contentLength: 1000, etag: '"old"' });
    emit({ jobId: 42, type: 'begin', contentLength: 1000 });

    expect(onValidator).toHaveBeenLastCalledWith(undefined);
  });

  it('forwards a live speed-limit change to the native job', () => {
    const handle = startNativeDownload('https://example.test/model', '/tmp/model.part', {}, 1024)!;
    handle.setMaxBytesPerSecond(2048);
    expect(NativeModules['EvorezDownloads'].setSpeedLimit).toHaveBeenCalledWith(42, 2048);
  });

  it('ignores events belonging to an older native job', async () => {
    const onProgress = jest.fn();
    const handle = startNativeDownload('https://example.test/model', '/tmp/model.part', {}, 0, {
      onProgress,
    })!;
    emit({ jobId: 41, type: 'progress', bytesWritten: 999, contentLength: 1000 });
    expect(onProgress).not.toHaveBeenCalled();
    emit({ jobId: 42, type: 'done', statusCode: 200, bytesWritten: 0 });
    await expect(handle.promise).resolves.toBeDefined();
  });

  it('cancels a paused job instead of leaving it pending', async () => {
    const handle = startNativeDownload('https://example.test/model', '/tmp/model.part')!;
    emit({ jobId: 42, type: 'paused', bytesWritten: 100 });
    handle.cancel();
    expect(NativeModules['EvorezDownloads'].cancel).toHaveBeenCalledWith(42);
    emit({ jobId: 42, type: 'cancelled' });
    await expect(handle.promise).rejects.toThrow('Download cancelled');
  });
});
