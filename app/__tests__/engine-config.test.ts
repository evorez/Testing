import { Platform } from 'react-native';
import { DEFAULT_SETTINGS } from '../src/types';
import { applyProfile } from '../src/llama/perfProfiles';
import {
  getContext,
  isModelLoaded,
  loadModel,
  unloadModel,
} from '../src/llama/engine';

const llama = require('llama.rn');
const PATH = '/tmp/documents/models/test.gguf';

function fakeContext() {
  return {
    contextId: 1,
    model: { desc: 'mock', size: 1024, nParams: 1000 },
    completion: jest.fn(),
    stopCompletion: jest.fn(async () => {}),
    release: jest.fn(async () => {}),
  };
}

describe('native inference configuration', () => {
  beforeEach(async () => {
    await unloadModel();
    llama.initLlama.mockClear();
  });

  it('reuses a context only while the native configuration is unchanged', async () => {
    const settings = { ...DEFAULT_SETTINGS, contextSize: 1024 };
    const first = await loadModel(PATH, settings);
    const same = await loadModel(PATH, { ...settings });

    expect(same).toBe(first);
    expect(llama.initLlama).toHaveBeenCalledTimes(1);
    expect(isModelLoaded(PATH, settings)).toBe(true);

    const changed = { ...settings, contextSize: 2048 };
    const second = await loadModel(PATH, changed);

    expect(second).not.toBe(first);
    expect(llama.initLlama).toHaveBeenCalledTimes(2);
    expect(llama.initLlama.mock.calls[1][0].n_ctx).toBe(2048);
    expect(isModelLoaded(PATH, settings)).toBe(false);
    expect(isModelLoaded(PATH, changed)).toBe(true);
  });

  it('does not reuse a context after thread or GPU preference changes', async () => {
    const settings = { ...DEFAULT_SETTINGS, threads: 2, gpuLayers: 0 };
    await loadModel(PATH, settings);

    const threaded = { ...settings, threads: 3 };
    await loadModel(PATH, threaded);
    expect(llama.initLlama).toHaveBeenCalledTimes(2);
    expect(llama.initLlama.mock.calls[1][0].n_threads).toBe(3);
    expect(isModelLoaded(PATH, settings)).toBe(false);

    const gpu = { ...threaded, gpuLayers: 2 };
    await loadModel(PATH, gpu);
    expect(llama.initLlama).toHaveBeenCalledTimes(3);
    expect(llama.initLlama.mock.calls[2][0].n_gpu_layers).toBe(
      Platform.OS === 'ios' ? 2 : 0,
    );
    expect(isModelLoaded(PATH, gpu)).toBe(true);
  });

  it.each([
    ['battery-saver', 2, 1024],
    ['default', 4, 2048],
    ['performance', 6, 4096],
  ] as const)('loads the %s profile into native inference', async (id, threads, contextSize) => {
    await unloadModel();
    llama.initLlama.mockClear();
    const settings = { ...DEFAULT_SETTINGS, ...applyProfile(id, 8) };
    await loadModel(PATH, settings);
    expect(llama.initLlama).toHaveBeenCalledWith(
      expect.objectContaining({ n_threads: threads, n_ctx: contextSize }),
    );
  });

  it('releases an in-flight context when unload is requested', async () => {
    let finishFirst!: (value: ReturnType<typeof fakeContext>) => void;
    const firstNative = new Promise<ReturnType<typeof fakeContext>>(resolve => {
      finishFirst = resolve;
    });
    llama.initLlama.mockImplementationOnce(() => firstNative);
    const nativeContext = fakeContext();
    const settings = { ...DEFAULT_SETTINGS, contextSize: 1024 };

    const loading = loadModel(PATH, settings);
    const unloading = unloadModel();
    finishFirst(nativeContext);

    await loading;
    await unloading;
    expect(nativeContext.release).toHaveBeenCalled();
    expect(getContext()).toBeNull();
    expect(isModelLoaded(PATH, settings)).toBe(false);
  });

  it('waits for an older load before starting a different configuration', async () => {
    let finishFirst!: (value: ReturnType<typeof fakeContext>) => void;
    const firstNative = new Promise<ReturnType<typeof fakeContext>>(resolve => {
      finishFirst = resolve;
    });
    llama.initLlama
      .mockImplementationOnce(() => firstNative)
      .mockImplementationOnce(async () => fakeContext());

    const settings = { ...DEFAULT_SETTINGS, contextSize: 1024 };
    const first = loadModel(PATH, settings);
    const second = loadModel(PATH, { ...settings, contextSize: 4096 });

    expect(llama.initLlama).toHaveBeenCalledTimes(1);
    finishFirst(fakeContext());
    await first;
    await second;

    expect(llama.initLlama).toHaveBeenCalledTimes(2);
    expect(llama.initLlama.mock.calls[1][0].n_ctx).toBe(4096);
  });
});
