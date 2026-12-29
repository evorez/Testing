import { DEFAULT_SETTINGS } from '../src/types';
import {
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
