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

  it('removes the old drawer sections and offers model selection there', async () => {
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
    expect(findByLabel(tree.toJSON(), 'Choose model')).not.toBeNull();
    expect(
      findByLabel(tree.toJSON(), 'Model: none. Change model'),
    ).toBeNull();
  });

  it('shows a plain conversation title, not a model dropdown', async () => {
    const { tree, json } = await render(
      <AppProvider>
        <ThemeProvider>
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    expect(collectText(json)).toContain('Evorez Ai');
    expect(findByLabel(json, 'Conversation: Evorez Ai')).not.toBeNull();
    expect(findByLabel(json, 'Model: none. Change model')).toBeNull();

    await press(findByLabel(tree.toJSON(), 'Open menu'));
    await press(findByLabel(tree.toJSON(), 'Choose model')!);
    expect(findByLabel(tree.toJSON(), 'Close model picker')).not.toBeNull();
  });
});
