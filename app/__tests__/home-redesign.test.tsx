import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ConnectorBar } from '../src/components/ConnectorBar';
import { CloudScreen } from '../src/screens/CloudScreen';
import { AppProvider } from '../src/store/AppContext';
import { loadSettings } from '../src/store/settings';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  press,
  render,
} from '../test-utils/render';

describe('the solid home-screen redesign', () => {
  it('uses existing provider entries as connector shortcuts', async () => {
    const onOpenProvider = jest.fn();
    const { tree, json } = await render(
      <ThemeProvider override="light" material="solid">
        <ConnectorBar
          cloudProviders={{ openai: { apiKey: 'configured' } }}
          onOpenProvider={onOpenProvider}
        />
      </ThemeProvider>,
    );

    const texts = collectText(json);
    expect(texts).toEqual(
      expect.arrayContaining(['MCP connectors', 'OpenAI', 'Custom endpoint']),
    );

    await press(findByLabel(tree.toJSON(), 'OpenAI connector settings'));
    expect(onOpenProvider).toHaveBeenCalledWith('openai');
  });

  it('opens the requested existing provider editor', async () => {
    const { json } = await render(
      <AppProvider>
        <ThemeProvider override="light" material="solid">
          <CloudScreen initialProviderId="openai" onBack={() => {}} />
        </ThemeProvider>
      </AppProvider>,
    );

    const texts = collectText(json);
    expect(texts).toContain('OpenAI');
    expect(texts).toContain('API key');
    expect(texts).toContain('Base URL');
  });

  it('preserves an explicitly saved glass material preference', async () => {
    const storage = AsyncStorage as unknown as Record<string, jest.Mock>;
    storage.getItem.mockResolvedValueOnce(
      JSON.stringify({ material: 'glass' }),
    );

    await expect(loadSettings()).resolves.toMatchObject({ material: 'glass' });
  });
});
