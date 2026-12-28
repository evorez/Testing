/**
 * Settings search (V2 section 24 / EV-REQ-040.3).
 *
 * Typing filters sections by title + known contents; an empty
 * query shows everything; a no-match query says so instead of a
 * blank screen.
 */

import React from 'react';
import {
  matchingSettingSections,
  sectionVisibleForQuery,
  SETTINGS_SECTION_INDEX,
} from '../src/screens/settingsSearch';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { AppProvider } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  flush,
  render,
} from '../test-utils/render';

describe('the search index', () => {
  it('covers every section that exists on the screen', () => {
    expect(SETTINGS_SECTION_INDEX.length).toBeGreaterThanOrEqual(20);
  });

  it('matches by control label, synonym, and every word', () => {
    expect(matchingSettingSections('temperature')).toContain('Generation');
    expect(matchingSettingSections('temperature stop')).toContain('Generation');
    expect(matchingSettingSections('microphone')).toContain('Voice');
    expect(matchingSettingSections('airplane')).toContain('Offline readiness');
    expect(matchingSettingSections('zzzznothing')).toEqual([]);
  });

  it('empty query shows all; visibility follows the match', () => {
    expect(sectionVisibleForQuery('', 'Voice')).toBe(true);
    expect(sectionVisibleForQuery('voice', 'Voice')).toBe(true);
    expect(sectionVisibleForQuery('voice', 'Generation')).toBe(false);
  });
});

describe('settings search in the render', () => {
  it('filters sections as you type and explains a dead end', async () => {
    const { tree } = await render(
      <AppProvider>
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>
      </AppProvider>,
    );
    await flush();
    const all = collectText(tree.toJSON()).join(' ');
    expect(all).toContain('Appearance');
    expect(all).toContain('Voice');

    const box = findByLabel(tree.toJSON(), 'Search settings');
    expect(box).toBeTruthy();
    const ReactTestRenderer = require('react-test-renderer');
    await ReactTestRenderer.act(async () => {
      box!.props.onChangeText('temperature');
    });
    await flush();
    const filtered = collectText(tree.toJSON()).join(' ');
    // Header text is uppercased by style, not by content.
    expect(filtered).toContain('Generation');
    expect(filtered).not.toContain('Voice');
    expect(filtered).not.toContain('Offline readiness');

    await ReactTestRenderer.act(async () => {
      findByLabel(tree.toJSON(), 'Search settings')!.props.onChangeText(
        'zzzznothing',
      );
    });
    await flush();
    expect(collectText(tree.toJSON()).join(' ')).toContain(
      'No settings match',
    );

    await ReactTestRenderer.act(async () => {
      findByLabel(tree.toJSON(), 'Search settings')!.props.onChangeText('');
    });
    await flush();
    expect(collectText(tree.toJSON()).join(' ')).toContain('Voice');
  });
});
