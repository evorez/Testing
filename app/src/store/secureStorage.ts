import { NativeModules, Platform } from 'react-native';

/**
 * Optional native secret storage. Android uses the Keystore bridge; the
 * JavaScript fallback keeps older/test/iOS builds functional, but callers
 * can inspect `isSecureStorageAvailable` before making a security claim.
 */
type SecureNative = {
  encryptValue?: (value: string) => string;
  decryptValue?: (value: string) => string;
};

const native = NativeModules.EvorezSecureStorage as SecureNative | undefined;

/** Android credentials require the native Keystore path, even if it is missing. */
export const isAndroidPlatform = Platform.OS === 'android';

export const isSecureStorageAvailable = Boolean(
  isAndroidPlatform &&
    typeof native?.encryptValue === 'function' &&
    typeof native?.decryptValue === 'function',
);

export async function encryptSecret(value: string): Promise<string | null> {
  if (!isSecureStorageAvailable) return null;
  try {
    return native!.encryptValue!(value);
  } catch {
    return null;
  }
}

export async function decryptSecret(value: string): Promise<string | null> {
  if (!isSecureStorageAvailable) return null;
  try {
    return native!.decryptValue!(value);
  } catch {
    return null;
  }
}
