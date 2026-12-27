/**
 * An imported model, on the Models tab.
 *
 * This is the bug a user reported with a screenshot of the Models tab:
 * a model that had been imported from the device was showing a
 * "Download" button, and pressing it failed with
 *
 *   ENOENT: …/files/.local__Muse-Glimmer-….gguf.part: open failed:
 *   ENOENT (No such file or directory)
 *
 * The cause was that an imported model lives at
 * `models/imported__<name>`, but the app was looking for it at
 * `models/local__<name>__<name>` — the name a *downloaded* model gets.
 * So the app thought the file was not there, offered to download it
 * from a repo called "local/…", and the Hub answered 404.
 *
 * The card must offer "Load" for a model that is already on the device,
 * and must never offer to download one.
 */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';
import { collectText, render, type Json } from '../test-utils/render';
import type { ModelEntry } from '../src/types';

const RNFS = require('@dr.pogodin/react-native-fs');

const IMPORTED: ModelEntry = {
  id: 'local:Muse-Glimmer-1.5-30B-Hermes-Agent-LoRA.gguf',
  name: 'Muse-Glimmer-1.5-30B-Hermes-Agent-LoRA',
  repo: 'local/Muse-Glimmer-1.5-30B-Hermes-Agent-LoRA.gguf',
  file: 'Muse-Glimmer-1.5-30B-Hermes-Agent-LoRA.gguf',
  params: '30B',
  quant: 'Q4',
  family: 'llama',
  license: 'unknown',
  uncensored: false,
  sizeBytes: 56_100_000,
  localPath:
    '/tmp/documents/models/imported__Muse-Glimmer-1.5-30B-Hermes-Agent-LoRA.gguf',
  notes: 'Imported. No chat template found.',
};

/** Seed the stored settings so the app restores the imported model. */
function seedSettings() {
  (AsyncStorage.getItem as jest.Mock).mockImplementation(
    async (key: string) => {
      if (key === 'phoneai.settings.v1') {
        return JSON.stringify({
          customModels: [IMPORTED],
          selectedModelId: null,
          allowNetworkTools: false,
          theme: 'light',
        });
      }
      return null;
    },
  );
}

function screen() {
  return (
    <AppProvider>
      <ThemeProvider>
        <ModelsScreen />
      </ThemeProvider>
    </AppProvider>
  );
}

/**
 * The texts that belong to one model's card.
 *
 * The card is the smallest part of the tree that holds the model's name
 * *and* its action, so this finds the card and not the screen around it.
 */
function cardTexts(node: Json, name: string): string[] {
  const found: string[][] = [];

  (function walk(current: Json) {
    if (current == null) return;
    if (typeof current === 'string' || typeof current === 'number') return;
    if (Array.isArray(current)) {
      current.forEach(walk);
      return;
    }
    const texts = collectText(current);
    if (
      texts.includes(name) &&
      (texts.includes('Load') ||
        texts.includes('Download') ||
        texts.includes('Needs a base model'))
    ) {
      found.push(texts);
    }
    (current.children ?? []).forEach(walk);
  })(node);

  expect(found.length).toBeGreaterThan(0);
  return found.sort((a, b) => a.length - b.length)[0];
}

describe('an imported model', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    seedSettings();

    // The imported file is on the device, under the name it was
    // imported as.
    RNFS.exists.mockImplementation(
      async (p: string) => p === IMPORTED.localPath,
    );
  });

  it('is recognised as being on the device', async () => {
    const { json } = await render(screen());
    const card = cardTexts(json, IMPORTED.name);

    // It is there, so the card says so and offers to load it.
    expect(card).toContain('✓ downloaded');
    expect(card).toContain('Load');
  });

  it('is never offered for download', async () => {
    const { json } = await render(screen());
    const card = cardTexts(json, IMPORTED.name);

    // A catalog model that is not on the device does get a Download
    // button — this one must not, because there is no repo to fetch it
    // from.
    expect(card).not.toContain('Download');
  });

  it('offers a way to remove it', async () => {
    const { json } = await render(screen());
    expect(collectText(json)).toContain('Delete');
  });

  it('says an adapter needs a base model instead of offering Load', async () => {
    // A LoRA cannot be loaded on its own: llama.cpp refuses it with a
    // bare "Failed to load model". The card says what the file is, so
    // the person is not left guessing.
    const adapter = { ...IMPORTED, kind: 'adapter' as const };
    (AsyncStorage.getItem as jest.Mock).mockImplementation(
      async (key: string) => {
        if (key === 'phoneai.settings.v1') {
          return JSON.stringify({
            customModels: [adapter],
            selectedModelId: null,
            allowNetworkTools: false,
            theme: 'light',
          });
        }
        return null;
      },
    );

    const { json } = await render(screen());
    const card = cardTexts(json, adapter.name);

    expect(card).toContain('Needs a base model');
    expect(card).not.toContain('Load');
  });

  it('leaves the catalog models with their Download button', async () => {
    const { json } = await render(screen());

    // The fix must not have taken the Download button away from the
    // models that really do live on the Hub — and the check above is
    // only meaningful if this one still finds one.
    const card = cardTexts(json, 'Gemma 3 1B — Abliterated');
    expect(card).toContain('Download');
    expect(card).not.toContain('Load');
  });
});
