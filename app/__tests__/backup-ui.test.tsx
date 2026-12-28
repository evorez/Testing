/**
 * Backup UI flow (043.2/043.4): paste → preview with counts (restores
 * nothing) → explicit restore. Wrong password explains itself and
 * restores nothing.
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { encryptBackupData, type BackupData } from '../src/llama/backup';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { AppProvider } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
} from '../test-utils/render';

const store = new Map<string, string>();
const mock = AsyncStorage as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
});

const fixture = (): string => {
  const data: BackupData = {
    version: 1,
    exportedAt: 1700000000000,
    conversations: [
      { id: 'c_restored', title: 'Restored chat', createdAt: 1, updatedAt: 2, messages: [] },
    ],
    documents: [],
  };
  return JSON.stringify(
    encryptBackupData(data, 'correct horse', {
      iterations: 1000,
      salt: new Uint8Array(16).fill(3),
      nonce: new Uint8Array(12).fill(4),
    }),
  );
};

async function renderSettings() {
  const rendered = await render(
    <AppProvider>
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>
    </AppProvider>,
  );
  await flush();
  return rendered;
}

async function type(tree: any, label: string, value: string) {
  const ReactTestRenderer = require('react-test-renderer');
  const node = findByLabel(tree.toJSON(), label);
  expect(node).toBeTruthy();
  await ReactTestRenderer.act(async () => {
    node!.props.onChangeText(value);
  });
  await flush();
}

async function tap(tree: any, label: string) {
  const node = findByLabel(tree.toJSON(), label);
  expect(node).toBeTruthy();
  await press(node);
  await flush();
}

describe('backup settings UI', () => {
  it('previews counts without restoring, then restores on confirm', async () => {
    const { tree } = await renderSettings();
    await type(tree, 'Backup password', 'correct horse');
    await type(tree, 'Backup text', fixture());
    await tap(tree, 'Preview backup');
    const afterPreview = collectText(tree.toJSON()).join(' ');
    expect(afterPreview).toContain('1 chats');
    expect(afterPreview).toContain('Nothing has been restored yet');
    expect(store.get('phoneai.conversations.v2') ?? '').not.toContain('c_restored');

    await tap(tree, 'Restore backup');
    const afterRestore = collectText(tree.toJSON()).join(' ');
    expect(afterRestore).toContain('Restored 1 chats');
    expect(store.get('phoneai.conversations.v2') ?? '').toContain('c_restored');
  });

  it('wrong password explains and restores nothing', async () => {
    const { tree } = await renderSettings();
    await type(tree, 'Backup password', 'wrong password');
    await type(tree, 'Backup text', fixture());
    await tap(tree, 'Preview backup');
    const text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Wrong password');
    expect(findByLabel(tree.toJSON(), 'Restore backup')).toBeNull();
  });
});
