/**
 * The Models section — Discover merged into it.
 *
 * The request was:
 *
 *   "Models section & discover aik hi rkho" — keep them as one place.
 *   On entering it, sync automatically and show the best-liked models
 *   first, with the size sortable both ways, and without making the user
 *   search for anything.
 *   Download and load straight from that section.
 *
 * So the screen has to sync on entry, it has to default to the
 * community's favourites, it has to offer the size in both directions,
 * and every card has to carry the action that applies to it.
 */
import React from 'react';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';
import {
  collectText,
  findByLabel,
  findPressableByText,
  isSelected,
  press,
  render,
  waitFor,
} from '../test-utils/render';

function screen() {
  return (
    <AppProvider>
      <ThemeProvider>
        <ModelsScreen />
      </ThemeProvider>
    </AppProvider>
  );
}

/** Every URL the app asked for. */
function requestedUrls(): string[] {
  return (global.fetch as jest.Mock).mock.calls.map(call => String(call[0]));
}

describe('the Models section', () => {
  beforeEach(() => {
    (global.fetch as jest.Mock).mockClear();
  });

  it('never makes a live request', async () => {
    // The screen asks HuggingFace for the catalogue when it opens. If the
    // global fetch mock ever disappears, the suite starts making live
    // HTTPS requests and the run passes on one machine and fails on
    // another. This pins the guard in place.
    expect(jest.isMockFunction(global.fetch)).toBe(true);

    await render(screen());
  });

  it('syncs with HuggingFace as soon as it is opened', async () => {
    await render(screen());

    const listing = requestedUrls().find(url => url.includes('/api/models?'));
    expect(listing).toBeDefined();
    // Sorted by the community's likes...
    expect(listing).toContain('sort=likes');
    // ...and with no search term, because the user must not have to type
    // anything to see the good models.
    expect(listing).not.toContain('search=');
  });

  it('offers the size orders in both directions', async () => {
    const { json } = await render(screen());
    const texts = collectText(json);

    expect(texts).toContain('Size ↑');
    expect(texts).toContain('Size ↓');
  });

  it('starts on the most-liked order', async () => {
    const { json } = await render(screen());

    expect(isSelected(findPressableByText(json, 'Most liked'))).toBe(true);
    expect(isSelected(findPressableByText(json, 'Size ↑'))).toBe(false);
  });

  it('switches the order when a different chip is pressed', async () => {
    const { tree, json } = await render(screen());

    const bigger = findPressableByText(json, 'Size ↓');
    expect(bigger).not.toBeNull();

    await press(bigger);

    const after = tree.toJSON();
    expect(isSelected(findPressableByText(after, 'Size ↓'))).toBe(true);
    expect(isSelected(findPressableByText(after, 'Most liked'))).toBe(false);
  });

  it('says what it is showing, without the user asking', async () => {
    const { json } = await render(screen());
    const texts = collectText(json);

    expect(texts.some(t => t.startsWith('Synced with HuggingFace'))).toBe(true);
    // The curated builds are on the screen even before the Hub answers.
    expect(texts).toContain('Llama 3.2 3B Instruct');
  });

  it('can be filtered, but does not have to be', async () => {
    const { json } = await render(screen());

    // The search field is a filter over a list that is already full.
    const field = findByLabel(json, 'Filter models');
    expect(field).not.toBeNull();
    expect(field.props.placeholder).toBe('Filter models…');
    expect(collectText(json)).toContain('Llama 3.2 3B Instruct');
    expect(findPressableByText(json, 'Download')).not.toBeNull();
  });

  it('downloads straight from the section', async () => {
    const RNFS = require('@dr.pogodin/react-native-fs');
    const { json } = await render(screen());

    // No trip to a second screen: the card carries the action.
    const button = findPressableByText(json, 'Download');
    expect(button).not.toBeNull();

    await press(button);
    await waitFor(() => RNFS.downloadFile.mock.calls.length > 0);

    // The card pressed is the one that fetched the file.
    const calls = RNFS.downloadFile.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    expect(String(calls[0][0].fromUrl)).toContain('huggingface.co');
  });

  it('has no separate Discover section', async () => {
    const { json } = await render(screen());
    const texts = collectText(json);

    expect(texts).not.toContain('Discover');
  });
});
