/**
 * Native facades (vault / biometrics / OCR): honest behaviour with
 * no native module, correct behaviour with one, and — for the
 * vault — proof that cloud keys never sit in AsyncStorage in
 * plaintext once the Keystore path is active (EV-REQ-027).
 */

import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  decryptSecret,
  encryptSecret,
  vaultAvailable,
  vaultModulePresent,
} from '../src/llama/vault';
import {
  authenticateUnlock,
  biometricAvailability,
  BiometricError,
} from '../src/llama/biometrics';
import { ocrAvailable, ocrImageText } from '../src/llama/ocr';
import { transcribeOfflineAudio } from '../src/llama/whisper';
import { runTool, toolDefinitions } from '../src/agent/tools';
import {
  DEFAULT_PERSISTED,
  loadSettings,
  saveSettings,
} from '../src/store/settings';
import { flush } from '../test-utils/render';

const store = new Map<string, string>();
const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
const NM = NativeModules as Record<string, unknown>;

beforeEach(() => {
  store.clear();
  delete NM.EvorezVault;
  delete NM.EvorezBiometrics;
  delete NM.EvorezOcr;
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
});

function installFakeVault() {
  NM.EvorezVault = {
    encrypt: jest.fn(async (p: string) => 'vault1:' + Buffer.from(p).toString('base64')),
    decrypt: jest.fn(async (c: string) => Buffer.from(c.slice(7), 'base64').toString('utf8')),
    isAvailable: jest.fn(async () => ({ available: true })),
  };
}

describe('without native modules', () => {
  it('vault says unavailable and refuses to encrypt', async () => {
    expect(vaultModulePresent()).toBe(false);
    expect(await vaultAvailable()).toBe(false);
    await expect(encryptSecret('sk-x')).rejects.toThrow(/not available in this build/);
    await expect(decryptSecret('whatever')).rejects.toThrow(/not available/);
  });

  it('biometrics reports unavailable, OCR says so plainly', async () => {
    expect(await biometricAvailability()).toEqual({
      available: false,
      hasBiometric: false,
    });
    await expect(authenticateUnlock()).rejects.toBeInstanceOf(BiometricError);
    expect(ocrAvailable()).toBe(false);
    await expect(ocrImageText('/tmp/x.png')).rejects.toThrow(
      /not available in this build/,
    );
  });
});

describe('with a (fake) vault module', () => {
  it('round-trips secrets', async () => {
    installFakeVault();
    const enc = await encryptSecret('sk-roundtrip');
    expect(enc).not.toContain('sk-roundtrip');
    expect(await decryptSecret(enc)).toBe('sk-roundtrip');
  });

  it('saveSettings encrypts keys at rest; loadSettings restores them', async () => {
    installFakeVault();
    await saveSettings({
      ...DEFAULT_PERSISTED,
      cloudProviders: {
        openrouter: { apiKey: 'sk-test-123', model: 'some/model', baseUrl: 'https://x' },
      },
    });
    const atRest = store.get('phoneai.settings.v1') ?? '';
    expect(atRest).not.toContain('sk-test-123');
    expect(atRest).toContain('some/model');
    const vaultRaw = store.get('phoneai.vault.v1') ?? '';
    expect(vaultRaw).toContain('vault1:');
    expect(vaultRaw).not.toContain('sk-test-123');

    const loaded = await loadSettings();
    expect(loaded.cloudProviders.openrouter.apiKey).toBe('sk-test-123');
    expect(loaded.cloudProviders.openrouter.model).toBe('some/model');
    expect(loaded.cloudProviders.openrouter.baseUrl).toBe('https://x');
  });

  it('migrates legacy plaintext keys on load', async () => {
    installFakeVault();
    store.set(
      'phoneai.settings.v1',
      JSON.stringify({
        cloudProviders: { openrouter: { apiKey: 'sk-legacy-9', model: 'm2' } },
      }),
    );
    const loaded = await loadSettings();
    expect(loaded.cloudProviders.openrouter.apiKey).toBe('sk-legacy-9');
    await flush();
    // The migration rewrite happened without the caller asking.
    expect(store.get('phoneai.settings.v1') ?? '').not.toContain('sk-legacy-9');
    expect(store.get('phoneai.vault.v1') ?? '').toContain('vault1:');
  });

  it('without a vault, settings keep the previous behaviour (documented fallback)', async () => {
    await saveSettings({
      ...DEFAULT_PERSISTED,
      cloudProviders: { openrouter: { apiKey: 'sk-plain' } },
    });
    expect(store.get('phoneai.settings.v1') ?? '').toContain('sk-plain');
    const loaded = await loadSettings();
    expect(loaded.cloudProviders.openrouter.apiKey).toBe('sk-plain');
  });
});

describe('with fake biometrics + OCR modules', () => {
  it('maps cancel codes to plain words', async () => {
    NM.EvorezBiometrics = {
      availability: jest.fn(async () => ({
        available: true,
        hasBiometric: true,
        biometricStatus: 0,
        eitherStatus: 0,
      })),
      authenticate: jest.fn(async () => {
        throw Object.assign(new Error('canceled'), { code: 'BIOMETRICS_13' });
      }),
    };
    expect(await biometricAvailability()).toEqual({
      available: true,
      hasBiometric: true,
    });
    await expect(authenticateUnlock()).rejects.toThrow('Unlock cancelled.');
  });

  it('OCR returns the native text', async () => {
    NM.EvorezOcr = { recognize: jest.fn(async () => 'Hello from page') };
    expect(ocrAvailable()).toBe(true);
    expect(await ocrImageText('file:///tmp/p.png')).toBe('Hello from page');
  });
});

describe('capability gates that stay closed honestly', () => {
  it('whisper facade refuses instead of pretending to transcribe', async () => {
    await expect(transcribeOfflineAudio('/tmp/a.wav')).rejects.toThrow(
      /not included in this build/,
    );
  });

  it('generate_image tool spends nothing and says why', async () => {
    const names = toolDefinitions(true).map((t: any) => t.function.name);
    expect(names).toContain('generate_image');
    const out = await runTool(
      'generate_image',
      { prompt: 'a cat' },
      { allowNetwork: true } as never,
    );
    expect(out).toContain('Error:');
    expect(out).toContain('nothing was generated and nothing was charged');
  });
});
