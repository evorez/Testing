/**
 * Performance profiles (V2 section 08 / EV-REQ-024.1-.2).
 *
 *   1. Profiles bundle only the settings that really change
 *      inference here (threads/context/max tokens); thread asks
 *      clamp to cores and to the engine's own cap of 8.
 *   2. Inference of the label for pre-profile settings is exact —
 *      matching values earn the name, anything else is Custom.
 *   3. Settings migration: stored profile wins; absent infers.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  PERF_PROFILES,
  applyProfile,
  inferProfile,
  isPerfProfileId,
} from '../src/llama/perfProfiles';
import { loadSettings } from '../src/store/settings';

const mock = AsyncStorage as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  mock.getItem.mockImplementation(async () => null);
});

describe('applyProfile', () => {
  it('bundles threads, context and max tokens', () => {
    expect(applyProfile('battery-saver', 8)).toEqual({
      threads: 2,
      contextSize: 1024,
      maxTokens: 256,
    });
    expect(applyProfile('maximum', 8)).toEqual({
      threads: 8,
      contextSize: 8192,
      maxTokens: 2048,
    });
  });

  it('never asks for more threads than the device has cores', () => {
    expect(applyProfile('maximum', 4).threads).toBe(4);
    expect(applyProfile('performance', 2).threads).toBe(2);
  });

  it('has four named profiles plus the implicit custom', () => {
    expect(PERF_PROFILES.map(p => p.id)).toEqual([
      'battery-saver',
      'balanced',
      'performance',
      'maximum',
    ]);
  });
});

describe('inferProfile + isPerfProfileId', () => {
  it('names exact preset matches only', () => {
    expect(inferProfile({ threads: 4, contextSize: 2048, maxTokens: 512 })).toBe(
      'balanced',
    );
    expect(inferProfile({ threads: 4, contextSize: 2048, maxTokens: 999 })).toBe(
      'custom',
    );
    expect(inferProfile({ threads: 3, contextSize: 1024, maxTokens: 256 })).toBe(
      'custom',
    );
  });

  it('validates stored ids strictly', () => {
    expect(isPerfProfileId('performance')).toBe(true);
    expect(isPerfProfileId('turbo')).toBe(false);
    expect(isPerfProfileId(undefined)).toBe(false);
  });
});

describe('settings migration', () => {
  it('infers balanced for untouched defaults, custom for tuned values', async () => {
    mock.getItem.mockImplementation(async () =>
      JSON.stringify({ threads: 4, contextSize: 2048, maxTokens: 512 }),
    );
    expect((await loadSettings()).perfProfile).toBe('balanced');

    mock.getItem.mockImplementation(async () =>
      JSON.stringify({ threads: 5, contextSize: 2048, maxTokens: 512 }),
    );
    expect((await loadSettings()).perfProfile).toBe('custom');
  });

  it('keeps a stored profile even when values drift', async () => {
    mock.getItem.mockImplementation(async () =>
      JSON.stringify({ perfProfile: 'maximum', threads: 3 }),
    );
    const loaded = await loadSettings();
    expect(loaded.perfProfile).toBe('maximum');
    expect(loaded.threads).toBe(3);
  });
});

import React from 'react';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';

describe('profile chips in Settings', () => {
  it('apply the bundle and name the unavailable controls honestly', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="light" material="solid">
          <SettingsScreen category="performance" />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => api.current?.ready === true);

    const texts = collectText(tree.toJSON()).join(' ');
    expect(texts).toContain('Battery Saver');
    expect(texts).toContain('Maximum');
    expect(texts).toContain('Custom');
    // Controls this build cannot offer say so, with reasons.
    expect(texts).toContain('KV cache quantisation');
    expect(texts).toContain('Not supported by this llama.cpp build.');
    expect(texts).toContain('FlashAttention');

    await press(findByLabel(tree.toJSON(), 'Battery Saver profile'));
    await flush();
    expect(api.current!.settings.perfProfile).toBe('battery-saver');
    expect(api.current!.settings.contextSize).toBe(1024);
    expect(api.current!.settings.maxTokens).toBe(256);
  });
});
