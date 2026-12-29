import React from 'react';
import { Drawer } from '../src/components/Drawer';
import { CloudScreen } from '../src/screens/CloudScreen';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { AppProvider } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  press,
  render,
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

describe('Evorez Ai reference screens', () => {
  it('shows the Catalog tabs and popular model cards', async () => {
    const { json } = await render(withProviders(<ModelsScreen />));
    const texts = collectText(json);

    expect(texts).toEqual(
      expect.arrayContaining([
        'Catalog',
        'Installed',
        'Remote',
        'Popular Models',
        'Qwen 3.5 (0.8B)',
        'LFM3 1.7B Uncensored',
        'Gemma 3 (1B)',
        'Download',
      ]),
    );
  });

  it('keeps Installed and Remote as functional tabs', async () => {
    const { tree, json } = await render(
      withProviders(<ModelsScreen onOpenCloud={() => {}} />),
    );

    await press(findByLabel(tree.toJSON(), 'Installed'));
    const installed = collectText(tree.toJSON());
    expect(installed).toContain('Device');
    expect(installed).not.toContain('Popular Models');

    await press(findByLabel(tree.toJSON(), 'Remote'));
    const remote = collectText(tree.toJSON());
    expect(remote).toContain('API providers');
    expect(remote).not.toContain('Device');
    expect(json).toBeTruthy();
  });

  it('groups API providers and keeps Custom endpoint visible', async () => {
    const { json } = await render(
      withProviders(<CloudScreen onBack={() => {}} />),
    );
    const texts = collectText(json);

    expect(texts).toEqual(
      expect.arrayContaining([
        'API providers',
        'Connected providers',
        'Available providers',
        'Custom endpoint',
        'Anthropic',
        'OpenRouter',
      ]),
    );
  });

  it('shows a dedicated Settings index without removed support sections', async () => {
    const { json } = await render(withProviders(<SettingsScreen />));
    const texts = collectText(json);

    expect(texts).toEqual(
      expect.arrayContaining([
        'Personal',
        'AI & Models',
        'Intelligence',
        'Persona',
        'Agents',
        'Agent mode',
        'App preferences',
        'Appearance',
        'Local models',
        'Cloud models',
        'Generation',
        'Performance',
        'About Evorez Ai',
      ]),
    );
    expect(texts).not.toContain('Support & Legal');
    expect(texts).not.toContain('Community');
    expect(texts).not.toContain('Share the app');
  });

  it('offers Kya haal hai as a real empty-history quick prompt', async () => {
    const onQuickPrompt = jest.fn();
    const { tree, json } = await render(
      <ThemeProvider override="dark" material="solid">
        <Drawer
          visible
          conversations={[]}
          onSelect={() => {}}
          onClose={() => {}}
          onNewChat={() => {}}
          onOpenSettings={() => {}}
          onQuickPrompt={onQuickPrompt}
        />
      </ThemeProvider>,
    );
    const texts = collectText(json);

    expect(texts).toEqual(
      expect.arrayContaining([
        'Evorez Ai',
        'History',
        'Settings',
        'Kya haal hai',
      ]),
    );
    expect(texts).not.toContain('Images');
    expect(texts).not.toContain('Models');
    expect(texts).not.toContain('Agents');

    await press(findByLabel(tree.toJSON(), 'Start chat: Kya haal hai'));
    expect(onQuickPrompt).toHaveBeenCalledWith('Kya haal hai');
  });
});
