import React from 'react';
import { Composer } from '../src/components/Composer';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { findByLabel, press, render } from '../test-utils/render';

describe('composer actions', () => {
  it('keeps image attachment and New Chat independently reachable', async () => {
    const onPressAttachImage = jest.fn();
    const onPressNewChat = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <Composer
          value=""
          onChangeText={() => {}}
          onSend={() => {}}
          busy={false}
          placeholder="Ask anything…"
          onPressAttachImage={onPressAttachImage}
          onPressNewChat={onPressNewChat}
        />
      </ThemeProvider>,
    );

    await press(findByLabel(tree.toJSON(), 'Attach image')!);
    await press(findByLabel(tree.toJSON(), 'New chat')!);

    expect(onPressAttachImage).toHaveBeenCalledTimes(1);
    expect(onPressNewChat).toHaveBeenCalledTimes(1);
  });
});
