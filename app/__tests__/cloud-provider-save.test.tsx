import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from 'react-native';
import { CloudScreen } from '../src/screens/CloudScreen';
import { buildCloudEntries } from '../src/llama/cloud/catalog';
import { AppProvider, useApp } from '../src/store/AppContext';
import { encryptSecret } from '../src/store/secureStorage';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';

jest.mock('../src/store/secureStorage', () => ({
  isAndroidPlatform: true,
  isSecureStorageAvailable: true,
  encryptSecret: jest.fn(),
  decryptSecret: jest.fn(),
}));

const mockEncryptSecret = encryptSecret as jest.MockedFunction<
  typeof encryptSecret
>;
const storage = AsyncStorage as unknown as {
  getItem: jest.Mock;
  setItem: jest.Mock;
};

function ProviderStateProbe() {
  const { cloudProviders } = useApp();
  const provider = cloudProviders.openai;
  const models = buildCloudEntries(cloudProviders, {});
  return (
    <Text accessibilityLabel="Saved provider state">
      {JSON.stringify({
        apiKey: provider?.apiKey ?? '',
        model: provider?.model ?? '',
        apiKeyError: provider?.apiKeyError === true,
        cloudModels: models.map(model => model.id),
      })}
    </Text>
  );
}

function readProviderState(tree: ReactTestRenderer.ReactTestRenderer) {
  const probe = findByLabel(tree.toJSON(), 'Saved provider state');
  if (!probe) throw new Error('Saved provider state probe is missing');
  return JSON.parse(collectText(probe).join('')) as {
    apiKey: string;
    model: string;
    apiKeyError: boolean;
    cloudModels: string[];
  };
}

async function editField(
  tree: ReactTestRenderer.ReactTestRenderer,
  label: string,
  value: string,
) {
  const field = findByLabel(tree.toJSON(), label);
  if (!field) throw new Error(`Missing field: ${label}`);
  await ReactTestRenderer.act(async () => {
    field.props.onChangeText(value);
  });
}

async function saveProvider(tree: ReactTestRenderer.ReactTestRenderer) {
  const save = findByLabel(tree.toJSON(), 'Save provider');
  if (!save) throw new Error('Missing Save provider button');
  await press(save);
}

function findProviderWrite() {
  const write = storage.setItem.mock.calls.find(([, raw]) => {
    try {
      const saved = JSON.parse(raw as string);
      return saved.cloudProviders?.openai?.model === 'emulator-test-model';
    } catch {
      return false;
    }
  });
  if (!write) throw new Error('No persisted provider write containing the model');
  return write[1] as string;
}

describe('cloud provider save', () => {
  beforeEach(() => {
    mockEncryptSecret.mockReset();
    storage.getItem.mockReset().mockResolvedValue(null);
    storage.setItem.mockReset().mockResolvedValue(undefined);
  });

  it('waits for secure persistence and exposes the saved cloud model', async () => {
    let finishEncryption!: (value: string | null) => void;
    mockEncryptSecret.mockImplementation(
      () =>
        new Promise<string | null>(resolve => {
          finishEncryption = resolve;
        }),
    );

    const { tree } = await render(
      <AppProvider>
        <ThemeProvider override="dark" material="solid">
          <CloudScreen initialProviderId="openai" onBack={() => {}} />
          <ProviderStateProbe />
        </ThemeProvider>
      </AppProvider>,
    );

    await editField(tree, 'OpenAI API key', 'device-test-only');
    await editField(tree, 'Model id', 'emulator-test-model');
    await saveProvider(tree);
    await waitFor(() => mockEncryptSecret.mock.calls.length === 1);

    // The old fire-and-forget handler returned to the provider list while
    // this encryption was still pending. Save must wait for the real write.
    expect(findByLabel(tree.toJSON(), 'Save provider')).not.toBeNull();

    await ReactTestRenderer.act(async () => {
      finishEncryption('ciphertext');
      await flush(2);
    });
    await waitFor(() =>
      collectText(tree.toJSON()).includes('Connected'),
    );

    await waitFor(() => {
      const state = readProviderState(tree);
      return (
        state.apiKey === 'device-test-only' &&
        state.model === 'emulator-test-model' &&
        !state.apiKeyError &&
        state.cloudModels.includes('cloud:openai:emulator-test-model')
      );
    });
    expect(readProviderState(tree)).toEqual({
      apiKey: 'device-test-only',
      model: 'emulator-test-model',
      apiKeyError: false,
      cloudModels: ['cloud:openai:emulator-test-model'],
    });

    const raw = findProviderWrite();
    const saved = JSON.parse(raw);
    expect(saved.cloudProviders.openai).toMatchObject({
      apiKey: '',
      apiKeyEncrypted: 'ciphertext',
      model: 'emulator-test-model',
    });
    expect(raw).not.toContain('device-test-only');
  });

  it('marks encryption failure without a plaintext or usable cloud model', async () => {
    mockEncryptSecret.mockResolvedValue(null);

    const { tree } = await render(
      <AppProvider>
        <ThemeProvider override="dark" material="solid">
          <CloudScreen initialProviderId="openai" onBack={() => {}} />
          <ProviderStateProbe />
        </ThemeProvider>
      </AppProvider>,
    );

    await editField(tree, 'OpenAI API key', 'device-test-only');
    await editField(tree, 'Model id', 'emulator-test-model');
    await saveProvider(tree);

    await waitFor(() =>
      collectText(tree.toJSON()).includes(
        'Key needs attention — re-enter the API key',
      ),
    );
    expect(readProviderState(tree)).toEqual({
      apiKey: '',
      model: 'emulator-test-model',
      apiKeyError: true,
      cloudModels: [],
    });

    const raw = findProviderWrite();
    const saved = JSON.parse(raw);
    expect(saved.cloudProviders.openai).toMatchObject({
      apiKey: '',
      apiKeyError: true,
      model: 'emulator-test-model',
    });
    expect(saved.cloudProviders.openai.apiKeyEncrypted).toBeUndefined();
    expect(raw).not.toContain('device-test-only');
  });
});
