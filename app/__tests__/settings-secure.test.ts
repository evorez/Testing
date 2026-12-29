const KEY = 'phoneai.settings.v1';
const store = new Map<string, string>();
let mockSecureAvailable = true;
const mockEncrypt = jest.fn(
  async (value: string): Promise<string | null> => `cipher-${value.length}`,
);
const mockDecrypt = jest.fn(async (value: string) =>
  value.startsWith('cipher-') ? 'secret' : null,
);

type SettingsModule = typeof import('../src/store/settings');

function loadSettingsModule(): SettingsModule {
  let loaded: SettingsModule | undefined;
  jest.isolateModules(() => {
    loaded = require('../src/store/settings') as SettingsModule;
  });
  if (!loaded) throw new Error('Settings module did not load');
  return loaded;
}

beforeEach(() => {
  jest.resetModules();
  store.clear();
  mockSecureAvailable = true;
  jest.doMock('../src/store/secureStorage', () => ({
    isAndroidPlatform: true,
    isSecureStorageAvailable: mockSecureAvailable,
    encryptSecret: mockEncrypt,
    decryptSecret: mockDecrypt,
  }));
  jest.doMock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async (key: string) => store.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  }));
  mockEncrypt.mockReset();
  mockEncrypt.mockImplementation(async (value: string) => `cipher-${value.length}`);
  mockDecrypt.mockReset();
  mockDecrypt.mockImplementation(async (value: string) =>
    value.startsWith('cipher-') ? 'secret' : null,
  );
});

afterEach(() => {
  jest.dontMock('../src/store/secureStorage');
  jest.dontMock('@react-native-async-storage/async-storage');
});

describe('Android provider secret persistence', () => {
  it('encrypts a newly saved key and never writes plaintext', async () => {
    const { DEFAULT_PERSISTED, saveSettings } = loadSettingsModule();
    await saveSettings({
      ...DEFAULT_PERSISTED,
      cloudProviders: { openai: { apiKey: 'secret' } },
    });

    const raw = store.get(KEY)!;
    const saved = JSON.parse(raw);
    expect(saved.cloudProviders.openai.apiKey).toBe('');
    expect(saved.cloudProviders.openai.apiKeyEncrypted).toBe('cipher-6');
    expect(raw).not.toContain('secret');
  });

  it('migrates legacy plaintext during load without retaining it', async () => {
    const { DEFAULT_PERSISTED, loadSettings } = loadSettingsModule();
    store.set(
      KEY,
      JSON.stringify({
        ...DEFAULT_PERSISTED,
        cloudProviders: { openai: { apiKey: 'secret' } },
      }),
    );

    const loaded = await loadSettings();
    expect(loaded.cloudProviders.openai.apiKey).toBe('secret');
    const raw = store.get(KEY)!;
    expect(JSON.parse(raw).cloudProviders.openai.apiKey).toBe('');
    expect(raw).not.toContain('secret');
  });

  it('marks unreadable ciphertext and preserves it for re-entry', async () => {
    const { DEFAULT_PERSISTED, loadSettings } = loadSettingsModule();
    store.set(
      KEY,
      JSON.stringify({
        ...DEFAULT_PERSISTED,
        cloudProviders: {
          openai: { apiKey: '', apiKeyEncrypted: 'not-decryptable' },
        },
      }),
    );

    const loaded = await loadSettings();
    expect(loaded.cloudProviders.openai.apiKeyError).toBe(true);
    expect(loaded.cloudProviders.openai.apiKey).toBe('');
    expect(JSON.parse(store.get(KEY)!).cloudProviders.openai.apiKeyEncrypted).toBe(
      'not-decryptable',
    );
  });

  it('reports encryption failure without persisting a plaintext fallback', async () => {
    mockEncrypt.mockResolvedValueOnce(null);
    const { DEFAULT_PERSISTED, saveSettings } = loadSettingsModule();
    const onError = jest.fn();
    await saveSettings(
      {
        ...DEFAULT_PERSISTED,
        cloudProviders: { openai: { apiKey: 'secret' } },
      },
      onError,
    );

    expect(onError).toHaveBeenCalledWith(['openai']);
    const raw = store.get(KEY)!;
    expect(JSON.parse(raw).cloudProviders.openai.apiKeyError).toBe(true);
    expect(raw).not.toContain('secret');
  });

  it('requires re-authorization without deleting a legacy credential when the bridge is unavailable', async () => {
    mockSecureAvailable = false;
    const { DEFAULT_PERSISTED, loadSettings, saveSettings } = loadSettingsModule();
    const onError = jest.fn();
    await saveSettings(
      {
        ...DEFAULT_PERSISTED,
        cloudProviders: { openai: { apiKey: 'secret' } },
      },
      onError,
    );
    expect(onError).toHaveBeenCalledWith(['openai']);
    expect(store.get(KEY)).not.toContain('secret');

    const legacy = JSON.stringify({
      ...DEFAULT_PERSISTED,
      cloudProviders: { openai: { apiKey: 'secret' } },
    });
    store.set(KEY, legacy);
    const loaded = await loadSettings();
    expect(loaded.cloudProviders.openai.apiKey).toBe('');
    expect(loaded.cloudProviders.openai.apiKeyError).toBe(true);
    // The old record is deliberately left byte-for-byte intact. It may be
    // the only copy; the UI asks the person to re-enter the key instead.
    expect(store.get(KEY)).toBe(legacy);
  });

  it('does not erase a preserved legacy credential on a later settings write', async () => {
    mockSecureAvailable = false;
    const { DEFAULT_PERSISTED, loadSettings, saveSettings } = loadSettingsModule();
    const legacy = JSON.stringify({
      ...DEFAULT_PERSISTED,
      cloudProviders: { openai: { apiKey: 'secret' } },
    });
    store.set(KEY, legacy);

    const loaded = await loadSettings();
    await saveSettings({ ...loaded, temperature: 0.8 });

    const saved = JSON.parse(store.get(KEY)!);
    expect(saved.temperature).toBe(0.8);
    expect(saved.cloudProviders.openai.apiKey).toBe('secret');
    expect(saved.cloudProviders.openai.apiKeyError).toBe(true);
  });

  it('still allows an explicit key clear to remove a preserved credential', async () => {
    mockSecureAvailable = false;
    const { DEFAULT_PERSISTED, loadSettings, saveSettings } = loadSettingsModule();
    store.set(
      KEY,
      JSON.stringify({
        ...DEFAULT_PERSISTED,
        cloudProviders: { openai: { apiKey: 'secret' } },
      }),
    );
    const loaded = await loadSettings();
    await saveSettings({
      ...loaded,
      cloudProviders: { openai: { apiKey: '', apiKeyError: false } },
    });

    const saved = JSON.parse(store.get(KEY)!);
    expect(saved.cloudProviders.openai.apiKey).toBe('');
    expect(saved.cloudProviders.openai.apiKeyEncrypted).toBeUndefined();
    expect(store.get(KEY)).not.toContain('secret');
  });
});
