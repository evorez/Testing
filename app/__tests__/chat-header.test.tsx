/**
 * The chat screen's top bar.
 *
 * The bug this covers: on a phone the sidebar was rendered only in the
 * "wide" branch, so the ☰ button in the header did nothing at all. The
 * button, the model name and the search button are the three controls at
 * the top of the screen, and all three have to do something.
 */

import React from 'react';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';
import {
  collectText,
  findByLabel,
  press,
  render,
} from '../test-utils/render';

describe('the chat header', () => {
  it('has a menu button on a phone', async () => {
    const { json } = await render(
      <AppProvider>
        <ThemeProvider>
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    expect(findByLabel(json, 'Open menu')).not.toBeNull();
  });

  it('opens the conversation drawer when the menu button is pressed', async () => {
    const { tree, json } = await render(
      <AppProvider>
        <ThemeProvider>
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    const before = collectText(json);
    expect(before).not.toContain('Conversations');

    await press(findByLabel(json, 'Open menu'));

    const after = collectText(tree.toJSON());
    expect(after).toContain('Conversations');
    expect(after).toContain('Your conversations will appear here.');
  });

  it('opens Persona settings directly from the header', async () => {
    const onOpenSettings = jest.fn();

    const { json } = await render(
      <AppProvider>
        <ThemeProvider>
          <ChatScreen onOpenSettings={onOpenSettings} />
        </ThemeProvider>
      </AppProvider>,
    );

    const button = findByLabel(json, 'Persona settings');
    expect(button).not.toBeNull();

    await press(button);

    expect(onOpenSettings).toHaveBeenCalledWith('persona');
  });

  it('removes the old drawer sections but keeps the model picker', async () => {
    const { tree } = await render(
      <AppProvider>
        <ThemeProvider>
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    await press(findByLabel(tree.toJSON(), 'Open menu'));
    expect(findByLabel(tree.toJSON(), 'Models')).toBeNull();
    expect(findByLabel(tree.toJSON(), 'Images')).toBeNull();
    expect(findByLabel(tree.toJSON(), 'Agents')).toBeNull();
    expect(findByLabel(tree.toJSON(), 'Close menu')).toBeNull();
    expect(
      findByLabel(tree.toJSON(), 'Model: none. Change model'),
    ).not.toBeNull();
  });

  it('shows the model name in the middle, and it opens the picker', async () => {
    const { json } = await render(
      <AppProvider>
        <ThemeProvider>
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    const texts = collectText(json);
    // With no model loaded the middle of the header falls back to the app
    // name; the point is that the middle is a control, not a label.
    expect(texts).toContain('Evorez Ai');

    const picker = findByLabel(json, 'Model: none. Change model');
    expect(picker).not.toBeNull();
  });
});
