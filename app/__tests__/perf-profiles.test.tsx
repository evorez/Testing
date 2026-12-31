/**
 * Three real runtime profiles, device-safe values, and lossless migration
 * of the older Balanced/Maximum labels.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  PERF_PROFILES,
  applyProfile,
  inferProfile,
  isPerfProfileId,
} from '../src/llama/perfProfiles';
import { loadSettings } from '../src/store/settings';
import { runTurn } from '../src/agent/runner';
import { DEFAULT_SETTINGS } from '../src/types';

const mock = AsyncStorage as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  mock.getItem.mockImplementation(async () => null);
});

describe('applyProfile', () => {
  it('bundles only threads, context and max tokens', () => {
    expect(applyProfile('battery-saver', 8)).toEqual({
      threads: 2,
      contextSize: 1024,
      maxTokens: 256,
    });
    expect(applyProfile('performance', 8)).toEqual({
      threads: 6,
      contextSize: 4096,
      maxTokens: 1024,
    });
    expect(applyProfile('default', 8)).not.toHaveProperty('temperature');
    expect(applyProfile('default', 8)).not.toHaveProperty('topP');
  });

  it('never asks for more threads than the device has cores', () => {
    expect(applyProfile('performance', 2).threads).toBe(2);
    // Deprecated inputs remain safe for old callers, but are not UI options.
    expect(applyProfile('maximum', 4).threads).toBe(4);
  });

  it('reduces context and threads on low-RAM devices', () => {
    const lowRam = applyProfile('performance', 8, 1536);
    expect(lowRam.threads).toBe(2);
    expect(lowRam.contextSize).toBe(1024);
    expect(lowRam.maxTokens).toBeLessThanOrEqual(lowRam.contextSize);

    const mediumRam = applyProfile('performance', 8, 3072);
    expect(mediumRam.threads).toBe(4);
    expect(mediumRam.contextSize).toBe(2048);
  });

  it('has exactly three named profiles plus the custom state', () => {
    expect(PERF_PROFILES.map(p => p.id)).toEqual([
      'battery-saver',
      'default',
      'performance',
    ]);
    expect(PERF_PROFILES.map(p => p.label)).toEqual([
      'Battery Saver',
      'Default',
      'Performance',
    ]);
  });
});

describe('runtime profile wiring', () => {
  it('passes the selected profile token limit to the native completion', async () => {
    const values = applyProfile('battery-saver', 8);
    const captured: any[] = [];
    await runTurn({
      ctx: {
        completion: async (params: any) => {
          captured.push(params);
          return { content: 'ok', tokens_predicted: 1 };
        },
      },
      history: [],
      userInput: 'hello',
      settings: { ...DEFAULT_SETTINGS, ...values },
      toolCtx: { sandboxRoot: '/tmp', allowNetwork: false },
    });
    expect(captured[0].n_predict).toBe(values.maxTokens);
  });
});

describe('inferProfile + isPerfProfileId', () => {
  it('names exact current preset matches only', () => {
    expect(inferProfile({ threads: 4, contextSize: 2048, maxTokens: 512 })).toBe(
      'default',
    );
    expect(
      inferProfile({ threads: 6, contextSize: 4096, maxTokens: 1024 }),
    ).toBe('performance');
    expect(inferProfile({ threads: 4, contextSize: 2048, maxTokens: 999 })).toBe(
      'custom',
    );
    expect(inferProfile({ threads: 3, contextSize: 1024, maxTokens: 256 })).toBe(
      'custom',
    );
  });

  it('validates current stored ids strictly', () => {
    expect(isPerfProfileId('performance')).toBe(true);
    expect(isPerfProfileId('default')).toBe(true);
    expect(isPerfProfileId('balanced')).toBe(false);
    expect(isPerfProfileId('turbo')).toBe(false);
    expect(isPerfProfileId(undefined)).toBe(false);
  });
});

describe('settings migration', () => {
  it('infers Default for untouched defaults and Custom for tuned values', async () => {
    mock.getItem.mockImplementation(async () =>
      JSON.stringify({ threads: 4, contextSize: 2048, maxTokens: 512 }),
    );
    expect((await loadSettings()).perfProfile).toBe('default');

    mock.getItem.mockImplementation(async () =>
      JSON.stringify({ threads: 5, contextSize: 2048, maxTokens: 512 }),
    );
    expect((await loadSettings()).perfProfile).toBe('custom');
  });

  it('keeps a current stored profile and its drifted numeric values', async () => {
    mock.getItem.mockImplementation(async () =>
      JSON.stringify({ perfProfile: 'performance', threads: 3 }),
    );
    const loaded = await loadSettings();
    expect(loaded.perfProfile).toBe('performance');
    expect(loaded.threads).toBe(3);
  });

  it('migrates legacy Balanced without changing customized values', async () => {
    mock.getItem.mockImplementation(async () =>
      JSON.stringify({
        perfProfile: 'balanced',
        threads: 4,
        contextSize: 2048,
        maxTokens: 512,
      }),
    );
    expect((await loadSettings()).perfProfile).toBe('default');

    mock.getItem.mockImplementation(async () =>
      JSON.stringify({
        perfProfile: 'balanced',
        threads: 5,
        contextSize: 3072,
        maxTokens: 768,
      }),
    );
    const tuned = await loadSettings();
    expect(tuned.perfProfile).toBe('custom');
    expect(tuned).toMatchObject({
      threads: 5,
      contextSize: 3072,
      maxTokens: 768,
    });
  });

  it('turns legacy Maximum into Custom instead of resetting its values', async () => {
    mock.getItem.mockImplementation(async () =>
      JSON.stringify({
        perfProfile: 'maximum',
        threads: 8,
        contextSize: 8192,
        maxTokens: 2048,
      }),
    );
    const loaded = await loadSettings();
    expect(loaded.perfProfile).toBe('custom');
    expect(loaded).toMatchObject({
      threads: 8,
      contextSize: 8192,
      maxTokens: 2048,
    });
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
  it('shows three profiles and applies a real bundle safely', async () => {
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
    expect(texts).toContain('Default');
    expect(texts).toContain('Performance');
    expect(texts).not.toContain('Maximum');
    expect(texts).not.toContain('Custom — your manual values');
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
