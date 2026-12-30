import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { AppProvider, useApp } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  createBackup,
  type EvorezBackup,
} from '../src/store/backup';
import { DEFAULT_PERSISTED } from '../src/store/settings';
import {
  collectText,
  findByLabel,
  press,
  render,
  waitFor,
} from '../test-utils/render';

function withProviders(element: React.ReactElement) {
  return (
    <AppProvider>
      <ThemeProvider override="dark" material="solid">
        {element}
      </ThemeProvider>
    </AppProvider>
  );
}

describe('redesigned Settings destinations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
  });

  it('exposes backup, storage, privacy, advanced and download destinations', async () => {
    const { json } = await render(
      withProviders(
        <SettingsScreen onOpenModels={() => {}} onOpenCloud={() => {}} />,
      ),
    );
    const texts = collectText(json);
    expect(texts).toEqual(
      expect.arrayContaining([
        'Backup & restore',
        'Storage',
        'Advanced',
        'Privacy & security',
        'Download settings',
      ]),
    );
  });

  it.each([
    ['privacy', 'Allow network tools'],
    ['downloads', 'Maximum download speed'],
    ['backup', 'Export a backup'],
    ['storage', 'Downloaded models'],
    ['app', 'Runtime & generation'],
  ] as const)('renders the real %s controls', async (category, label) => {
    const { tree } = await render(
      withProviders(
        <SettingsScreen category={category} onOpenModels={() => {}} />,
      ),
    );
    expect(findByLabel(tree.toJSON(), label)).toBeTruthy();
  });

  it('changes the real network-tools preference from Privacy', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="dark" material="solid">
          <SettingsScreen category="privacy" />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => api.current?.ready === true);
    await press(findByLabel(tree.toJSON(), 'Allow network tools')!);
    await waitFor(() => api.current?.settings.allowNetworkTools === true);
  });

  it('restores validated local data and keeps current provider keys', async () => {
    const storage = AsyncStorage as unknown as Record<string, jest.Mock>;
    const currentSettings = {
      ...DEFAULT_PERSISTED,
      cloudProviders: {
        openrouter: { apiKey: 'current-provider-key' },
      },
    };
    storage.getItem.mockImplementation(async (key: string) =>
      key === 'phoneai.settings.v1' ? JSON.stringify(currentSettings) : null,
    );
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

    const backup: EvorezBackup = createBackup({
      settings: {
        ...DEFAULT_PERSISTED,
        accentColor: 'green',
        fontScale: 'extra-large',
        cloudProviders: {
          openrouter: { apiKey: 'backup-key-must-not-win' },
        },
      },
      conversations: [
        {
          id: 'restored-chat',
          title: 'Restored chat',
          createdAt: 1,
          updatedAt: 2,
          messages: [],
        },
      ],
      projects: [],
      agents: [],
      memories: [],
      documents: [],
    });
    await ReactTestRenderer.act(async () => {
      await api.current!.restoreBackupAction(backup);
    });

    expect(api.current!.conversations[0]?.id).toBe('restored-chat');
    expect(api.current!.settings.accentColor).toBe('green');
    expect(api.current!.settings.fontScale).toBe('extra-large');
    expect(api.current!.settings.cloudProviders.openrouter.apiKey).toBe(
      'current-provider-key',
    );
  });
});
