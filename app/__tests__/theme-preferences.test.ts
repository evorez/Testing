import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadSettings } from '../src/store/settings';

describe('theme preference migration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads and normalizes accent and text-size preferences', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({ accentColor: 'green', fontScale: 'extra-large' }),
    );
    await expect(loadSettings()).resolves.toMatchObject({
      accentColor: 'green',
      fontScale: 'extra-large',
    });

    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({ accentColor: 'unknown', fontScale: 4 }),
    );
    await expect(loadSettings()).resolves.toMatchObject({
      accentColor: 'indigo',
      fontScale: 'default',
    });
  });

  it.each([
    ['light', 'light'],
    ['porcelain', 'light'],
    ['dark', 'dark'],
    ['amoled', 'dark'],
    ['midnight', 'dark'],
    ['aurora', 'system'],
    ['unexpected', 'system'],
  ])('normalizes %s to %s', async (stored, expected) => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({ theme: stored }),
    );

    await expect(loadSettings()).resolves.toMatchObject({ theme: expected });
  });
});
