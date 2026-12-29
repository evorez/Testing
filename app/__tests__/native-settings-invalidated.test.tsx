import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { AppProvider, useApp } from '../src/store/AppContext';
import { unloadModel } from '../src/llama/engine';
import type { ModelEntry } from '../src/types';
import { flush, render, waitFor } from '../test-utils/render';

const RNFS = require('@dr.pogodin/react-native-fs');
const llama = require('llama.rn');

const MODEL: ModelEntry = {
  id: 'local:settings-test.gguf',
  name: 'Settings test model',
  repo: 'local/settings-test.gguf',
  file: 'settings-test.gguf',
  params: '1B',
  quant: 'Q4_K_M',
  family: 'llama',
  license: 'unknown',
  uncensored: false,
  sizeBytes: 1024,
};

describe('native settings invalidate chat readiness', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    RNFS.exists.mockResolvedValue(true);
    RNFS.stat.mockResolvedValue({ size: 1024 });
    await unloadModel();
  });

  it('clears readiness for context, thread and GPU changes but not temperature', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    await render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
    await waitFor(() => api.current?.ready === true);

    const load = async () => {
      let result = false;
      await ReactTestRenderer.act(async () => {
        result = await api.current!.ensureModelLoaded(MODEL);
      });
      expect(result).toBe(true);
      expect(api.current!.selectedModelReady).toBe(true);
    };
    const update = async (patch: Record<string, unknown>) => {
      await ReactTestRenderer.act(async () => {
        await api.current!.updateSettings(patch);
      });
      await flush();
    };

    await load();
    await update({ temperature: 0.2 });
    expect(api.current!.selectedModelReady).toBe(true);

    await update({ contextSize: 4096 });
    expect(api.current!.selectedModelReady).toBe(false);
    await load();

    await update({ threads: 2 });
    expect(api.current!.selectedModelReady).toBe(false);
    await load();

    await update({ gpuLayers: 1 });
    expect(api.current!.selectedModelReady).toBe(false);
    await load();

    expect(llama.initLlama).toHaveBeenCalled();
  });
});
