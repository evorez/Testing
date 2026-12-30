import { NativeModules, Platform } from 'react-native';
import type { NetworkConnection, NetworkConnectionKind } from './downloadPolicy';

type NetworkModule = {
  connectionType?: () => string;
  isMetered?: () => boolean;
};

/**
 * Read the small native connectivity surface when it is available.
 * Tests and older binaries return `unknown`; callers must not interpret
 * that as Wi-Fi or as a measured metered state.
 */
export async function readNetworkConnection(): Promise<NetworkConnection> {
  if (Platform.OS !== 'android') return { kind: 'unknown' };
  const native = NativeModules['EvorezNetwork'] as NetworkModule | undefined;
  if (!native) return { kind: 'unknown' };
  try {
    const raw = native.connectionType?.();
    const kind: NetworkConnectionKind =
      raw === 'wifi' || raw === 'mobile' || raw === 'other' ? raw : 'unknown';
    return {
      kind,
      ...(native.isMetered ? { metered: native.isMetered() === true } : {}),
    };
  } catch {
    return { kind: 'unknown' };
  }
}
