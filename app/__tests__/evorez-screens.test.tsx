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

  it('groups assistant and model settings without removed support sections', async () => {
    const { json } = await render(
      withProviders(
        <SettingsScreen onOpenModels={() => {}} onOpenCloud={() => {}} />,
      ),
    );
    const texts = collectText(json);

    expect(texts).toEqual(
      expect.arrayContaining([
        'Assistant',
        'Assistant settings',
        'Agent mode · Agents · Persona · Personal memory',
        'Model & Performance',
        'Model settings',
        'Profiles · Generation · Model memory · Context · Downloads · Model Doctor',
        'Personal',
        'Models',
        'System',
        'Appearance',
        'Local models',
        'Cloud models',
        'About Evorez Ai',
      ]),
    );
    expect(texts).not.toContain('App preferences');
    expect(texts).not.toContain('AI & Models');
    expect(texts).not.toContain('Intelligence');
    expect(texts).not.toContain('Support & Legal');
    expect(texts).not.toContain('Community');
    expect(texts).not.toContain('Share the app');
  });

  it('keeps empty drawer history free of quick prompts and chat tools', async () => {
    const onQuickPrompt = jest.fn();
    const { json } = await render(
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
        'New chat',
        'History',
        'Your conversations will appear here.',
        'Settings',
      ]),
    );
    expect(texts).not.toContain('Kya haal hai');
    expect(texts).not.toContain('Chat tools');
    expect(texts).not.toContain('Images');
    expect(texts).not.toContain('Models');
    expect(texts).not.toContain('Agents');
    expect(onQuickPrompt).not.toHaveBeenCalled();
  });

  it('shows the requested assistant sections together', async () => {
    const { json } = await render(
      withProviders(<SettingsScreen category="assistant" />),
    );
    const texts = collectText(json);

    expect(texts).toEqual(
      expect.arrayContaining([
        'Agent mode',
        'Agents',
        'Persona',
        'Personal memory',
      ]),
    );
    expect(texts).not.toContain('Generation');
  });

  it('puts profiles first and keeps model memory inside Model & Performance', async () => {
    const { json } = await render(
      withProviders(<SettingsScreen category="modelPerformance" />),
    );
    const texts = collectText(json);

    expect(texts).toEqual(
      expect.arrayContaining([
        'Generation',
        'Performance',
        'Model memory',
        'Benchmark',
        'Context',
        'Model Doctor',
      ]),
    );
    expect(texts.indexOf('Performance')).toBeLessThan(
      texts.indexOf('Generation'),
    );
    expect(texts).not.toContain('Persona');
  });

  it('offers appearance, accent, text size, motion and material controls', async () => {
    const { json } = await render(
      withProviders(<SettingsScreen category="appearance" />),
    );
    const texts = collectText(json);

    expect(texts).toEqual(
      expect.arrayContaining([
        'System',
        'Light',
        'Dark',
        'Accent color',
        'Text size',
        'Reduce motion',
        'Opaque low-performance mode',
        'Glass material',
      ]),
    );
    expect(texts).not.toContain('Porcelain Light');
    expect(texts).not.toContain('Obsidian AMOLED');
    expect(texts).not.toContain('Midnight Graphite');
    expect(texts).not.toContain('Aurora Glass');
    expect(texts).not.toContain('Liquid Glass chrome');
  });
});
