/**
 * Credential vault facade (V2 section 11 / EV-REQ-027).
 *
 * Wraps the EvorezVault native module (Android Keystore AES-GCM).
 * The module is read at call time so tests can substitute a fake
 * and so a missing module degrades honestly instead of throwing at
 * import: every caller decides what "no vault" means (settings
 * persistence falls back to its previous behaviour and says so in
 * code comments; nothing pretends keys are protected when they
 * are not).
 */

import { NativeModules } from 'react-native';

export type VaultNative = {
  encrypt(plaintext: string): Promise<string>;
  decrypt(encoded: string): Promise<string>;
  isAvailable(): Promise<{ available: boolean; error?: string }>;
};

function native(): VaultNative | undefined {
  return (NativeModules as Record<string, unknown> | undefined)?.[
    'EvorezVault'
  ] as VaultNative | undefined;
}

export function vaultModulePresent(): boolean {
  return !!native()?.encrypt;
}

export async function vaultAvailable(): Promise<boolean> {
  const mod = native();
  if (!mod) return false;
  try {
    const result = await mod.isAvailable();
    return result?.available === true;
  } catch {
    return false;
  }
}

export async function encryptSecret(plaintext: string): Promise<string> {
  const mod = native();
  if (!mod) {
    throw new Error('The credential vault is not available in this build.');
  }
  return mod.encrypt(plaintext);
}

export async function decryptSecret(encoded: string): Promise<string> {
  const mod = native();
  if (!mod) {
    throw new Error('The credential vault is not available in this build.');
  }
  return mod.decrypt(encoded);
}
