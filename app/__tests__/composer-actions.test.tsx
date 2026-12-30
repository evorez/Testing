import React from 'react';
import { Composer } from '../src/components/Composer';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { findByLabel, press, render } from '../test-utils/render';

describe('composer actions', () => {
  it('keeps image attachment reachable without composer New Chat or voice controls', async () => {
    const onPressAttachImage = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <Composer
          value=""
          onChangeText={() => {}}
          onSend={() => {}}
          busy={false}
          placeholder="Message Evorez AI..."
          onPressAttachImage={onPressAttachImage}
        />
      </ThemeProvider>,
    );

    await press(findByLabel(tree.toJSON(), 'Attach image')!);

    expect(onPressAttachImage).toHaveBeenCalledTimes(1);
    expect(findByLabel(tree.toJSON(), 'New chat')).toBeNull();
    expect(findByLabel(tree.toJSON(), 'Dictate message')).toBeNull();
    expect(findByLabel(tree.toJSON(), 'Send message')).toBeTruthy();
  });

  it('offers model selection as an accessibility action, not a visible pill', async () => {
    const onOpenModelPicker = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <Composer
          value=""
          onChangeText={() => {}}
          onSend={() => {}}
          busy={false}
          placeholder="Message Evorez AI..."
          onOpenModelPicker={onOpenModelPicker}
        />
      </ThemeProvider>,
    );

    const input = findByLabel(tree.toJSON(), 'Message')!;
    expect(input.props.accessibilityActions).toEqual([
      { name: 'select-model', label: 'Choose model' },
    ]);
    expect(
      findByLabel(tree.toJSON(), 'Model: Choose a model. Change model'),
    ).toBeNull();
    input.props.onAccessibilityAction({
      nativeEvent: { actionName: 'select-model' },
    });
    expect(onOpenModelPicker).toHaveBeenCalledTimes(1);
  });

  it('does not enable send for an unfinished mention', async () => {
    const onSend = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <Composer
          value="hello @gem"
          onChangeText={() => {}}
          onSend={onSend}
          busy={false}
          placeholder="Message Evorez AI..."
        />
      </ThemeProvider>,
    );

    const send = findByLabel(tree.toJSON(), 'Send message')!;
    expect(send.props.accessibilityState.disabled).toBe(true);
    if (send.props.onClick) await press(send);
    expect(onSend).not.toHaveBeenCalled();
  });
});
