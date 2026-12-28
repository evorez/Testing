/**
 * App lock (V2 section 25 / EV-REQ-041.1).
 *
 * With biometricLock on: the chat is not rendered until the system
 * prompt succeeds; a cancel shows the lock screen with a retry;
 * and if the device cannot prompt at all the lock never engages
 * (nobody gets locked out of their own phone).
 */

import React from 'react';
import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../App';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';

const store = new Map<string, string>();
const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
const NM = NativeModules as Record<string, unknown>;

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
  store.set('phoneai.settings.v1', JSON.stringify({ biometricLock: true }));
});

afterEach(() => {
  delete NM.EvorezBiometrics;
});

function installBiometrics(authenticate: jest.Mock, available = true) {
  NM.EvorezBiometrics = {
    availability: jest.fn(async () => ({
      available,
      hasBiometric: available,
      biometricStatus: available ? 0 : 11,
      eitherStatus: available ? 0 : 11,
    })),
    authenticate,
  };
}

describe('app lock', () => {
  it('unlocks into the chat when the prompt succeeds', async () => {
    installBiometrics(jest.fn(async () => true));
    const { tree } = await render(<App />);
    await waitFor(() =>
      collectText(tree.toJSON()).join(' ').includes('Models'),
    );
    expect(collectText(tree.toJSON()).join(' ')).not.toContain(
      'Evorez Ai is locked',
    );
  });

  it('holds at the lock screen on cancel, then unlocks on retry', async () => {
    const authenticate = jest.fn(async (): Promise<boolean> => {
      throw Object.assign(new Error('canceled'), { code: 'BIOMETRICS_13' });
    });
    installBiometrics(authenticate);
    const { tree } = await render(<App />);
    await waitFor(() =>
      collectText(tree.toJSON()).join(' ').includes('Evorez Ai is locked'),
    );
    expect(collectText(tree.toJSON()).join(' ')).toContain('Unlock cancelled.');

    authenticate.mockResolvedValueOnce(true);
    await press(findByLabel(tree.toJSON(), 'Unlock Evorez Ai'));
    await flush();
    await waitFor(() =>
      collectText(tree.toJSON()).join(' ').includes('Models'),
    );
  });

  it('never engages when the device cannot prompt (no lockout)', async () => {
    installBiometrics(jest.fn(async () => true), false);
    const { tree } = await render(<App />);
    await waitFor(() =>
      collectText(tree.toJSON()).join(' ').includes('Models'),
    );
    expect(collectText(tree.toJSON()).join(' ')).not.toContain(
      'Evorez Ai is locked',
    );
  });
});
