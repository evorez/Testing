import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadSettings } from '../src/store/settings';

describe('theme preference migration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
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
