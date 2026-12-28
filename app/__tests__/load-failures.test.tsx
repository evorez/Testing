/**
 * Why a model did not load.
 *
 * A user reported two failures on a phone:
 *
 *   1. The chat said "Failed to load model" after they imported
 *      `Muse-Glimmer-1.5-30B-Hermes-Agent-LoRA.gguf`. That string comes
 *      from llama.cpp, and it was all the app said — no model, no reason.
 *      The file was a *LoRA adapter*: a small file that has to be
 *      applied to a base model and cannot be loaded on its own.
 *
 *   2. The device had 5.5 GB of memory and the model wanted far more,
 *      and the app did not say so before trying.
 *
 * So the rules these tests hold the app to:
 *
 *   - an adapter is recognised and refused, in words;
 *   - a model that cannot fit in this device's memory is refused, in
 *     words;
 *   - any other failure names the model and says what went wrong,
 *     instead of passing llama.cpp's bare string through.
 */
import React, { useEffect } from 'react';
import { Text } from 'react-native';
import { AppProvider, useApp } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { collectText, mount, waitForText } from '../test-utils/render';
import { unloadModel } from '../src/llama/engine';
import type { ModelEntry } from '../src/types';

const RNFS = require('@dr.pogodin/react-native-fs');
const llama = require('llama.rn');

const BASE: ModelEntry = {
  id: 'local:muse.gguf',
  name: 'Muse Glimmer 1.5 30B',
  repo: 'local/Muse-Glimmer-1.5-30B-Hermes-Agent-LoRA.gguf',
  file: 'Muse-Glimmer-1.5-30B-Hermes-Agent-LoRA.gguf',
  params: '30B',
  quant: 'Q4_K_M',
  family: 'llama',
  license: 'unknown',
  uncensored: false,
  sizeBytes: 56_100_000,
  localPath: '/tmp/documents/models/imported__muse.gguf',
};

/** Loads one model and shows whatever the app said about it. */
function Harness({ model }: { model: ModelEntry }) {
  const { ensureModelLoaded, engineStatus } = useApp();

  useEffect(() => {
    ensureModelLoaded(model);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Text>
      {engineStatus.state === 'error'
        ? engineStatus.message
        : engineStatus.state}
    </Text>
  );
}

function screen(model: ModelEntry) {
  return (
    <AppProvider>
      <ThemeProvider>
        <Harness model={model} />
      </ThemeProvider>
    </AppProvider>
  );
}

/** The text the app is showing right now. */
function shown(tree: { toJSON: () => any }): string {
  return collectText(tree.toJSON()).join(' ');
}

describe('a model that will not load', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    // The file is on the device.
    RNFS.exists.mockImplementation(async () => true);
    RNFS.stat.mockResolvedValue({ size: 1024 });
    // The engine keeps the loaded context between tests; without this
    // the second test would get the first test's model back.
    await unloadModel();
  });

  it('refuses a LoRA adapter and says why', async () => {
    const tree = await mount(screen({ ...BASE, kind: 'adapter' }));

    await waitForText(tree, 'LoRA adapter');
    // It must not have tried to hand the file to llama.cpp.
    expect(llama.initLlama).not.toHaveBeenCalled();
  });

  it('refuses a model that is bigger than the memory this device has', async () => {
    // The device profile reports a little over 2 GB usable; this model
    // wants 18 GB.
    const big: ModelEntry = {
      ...BASE,
      sizeBytes: 18 * 1024 ** 3,
    };

    const tree = await mount(screen(big));

    await waitForText(tree, 'memory');
    expect(llama.initLlama).not.toHaveBeenCalled();
  });

  it('names the model when llama.cpp refuses it', async () => {
    llama.initLlama.mockRejectedValueOnce(new Error('Failed to load model'));

    const tree = await mount(screen(BASE));

    await waitForText(tree, 'Muse Glimmer 1.5 30B');
    // The bare string from llama.cpp is not enough on its own.
    expect(shown(tree)).not.toContain('Failed to load model');
    expect(shown(tree)).toContain('LoRA');
  });

  it('passes on an error nobody recognises', async () => {
    llama.initLlama.mockRejectedValueOnce(new Error('something odd happened'));

    const tree = await mount(screen(BASE));

    await waitForText(tree, 'something odd happened');
  });
});
