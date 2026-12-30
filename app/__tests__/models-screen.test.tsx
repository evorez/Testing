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
import ReactTestRenderer from 'react-test-renderer';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import * as downloader from '../src/llama/downloader';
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
    expect(field.props.placeholder).toBe('Model, format or quant');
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

  it('resumes the same native handle after a real paused event', async () => {
    let onState: ((state: 'active' | 'paused') => void) | undefined;
    const handle = {
      cancel: jest.fn(),
      pause: jest.fn(),
      resume: jest.fn(),
      setMaxBytesPerSecond: jest.fn(),
      promise: new Promise<string>(() => {}),
    };
    const spy = jest
      .spyOn(downloader, 'downloadModel')
      .mockImplementation((_repo, _file, _onProgress, options) => {
        onState = options?.onState;
        return handle;
      });

    try {
      const { tree, json } = await render(screen());
      const download = findPressableByText(json, 'Download');
      expect(download).not.toBeNull();
      const modelName = String(download.props.accessibilityLabel).replace(
        /^Download /,
        '',
      );
      await press(download);
      await waitFor(() => !!onState);

      await ReactTestRenderer.act(async () => {
        onState?.('paused');
      });
      const resume = findByLabel(
        tree.toJSON(),
        `Resume the download of ${modelName}`,
      );
      expect(resume).not.toBeNull();
      await press(resume);

      expect(handle.resume).toHaveBeenCalledTimes(1);
      expect(handle.pause).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('exposes Discover as a section in the unified Model Hub', async () => {
    const { tree } = await render(screen());

    // EV-REQ-022 supersedes the earlier merged-list-only assertion. The
    // section is a control in the same screen, not a second screen or a
    // separate catalogue.
    expect(
      findByLabel(tree.toJSON(), 'Model Hub section: Discover'),
    ).toBeTruthy();
  });
});
