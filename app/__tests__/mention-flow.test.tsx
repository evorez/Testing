import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as RNFS from '@dr.pogodin/react-native-fs';
import { ChatScreen } from '../src/screens/ChatScreen';
import { AppProvider, useApp } from '../src/store/AppContext';
import { CATALOG } from '../src/llama/catalog';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  findByLabel,
  press,
  render,
  waitFor,
} from '../test-utils/render';

const storage = AsyncStorage as unknown as Record<string, jest.Mock>;
const nativeFS = RNFS as unknown as Record<string, jest.Mock>;

describe('composer model mention flow', () => {
  beforeEach(() => {
    storage.getItem.mockImplementation(async (key: string) =>
      key === 'phoneai.settings.v1'
        ? JSON.stringify({ selectedModelId: CATALOG[0].id })
        : null,
    );
    nativeFS.exists.mockResolvedValue(true);
  });

  afterEach(() => {
    storage.getItem.mockResolvedValue(null);
    nativeFS.exists.mockResolvedValue(false);
  });

  it('types @gem, filters the real picker, and removes only the mention', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="light" material="solid">
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => api.current?.ready === true);
    await waitFor(() => !!findByLabel(tree.toJSON(), 'Message'));

    await ReactTestRenderer.act(async () => {
      findByLabel(tree.toJSON(), 'Message')!.props.onSelectionChange({
        nativeEvent: { selection: { start: 0, end: 0 } },
      });
      findByLabel(tree.toJSON(), 'Message')!.props.onChangeText('hello @gem');
    });
    await ReactTestRenderer.act(async () => {
      findByLabel(tree.toJSON(), 'Message')!.props.onSelectionChange({
        nativeEvent: { selection: { start: 10, end: 10 } },
      });
    });

    await waitFor(() => !!findByLabel(tree.toJSON(), 'Search models'));
    expect(findByLabel(tree.toJSON(), 'Message')!.props.value).toBe(
      'hello @gem',
    );
    const model = CATALOG[2];
    await waitFor(() => !!findByLabel(tree.toJSON(), model.name));
    await press(findByLabel(tree.toJSON(), model.name)!);

    await waitFor(
      () => findByLabel(tree.toJSON(), 'Message')?.props.value === 'hello ',
    );
    expect(findByLabel(tree.toJSON(), 'Message')!.props.value).toBe('hello ');
    expect(api.current!.selectedModel?.id).toBe(model.id);
    expect(findByLabel(tree.toJSON(), 'Close model picker')).toBeNull();
  });
});
