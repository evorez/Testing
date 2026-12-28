/**
 * Biometric unlock facade (V2 section 25 / EV-REQ-041.1).
 *
 * Wraps EvorezBiometrics (AndroidX BiometricPrompt allowing a weak
 * biometric or the device credential). Errors are mapped to plain
 * sentences: the lock screen shows the reason and a retry, and the
 * app only locks when the device can actually show the prompt —
 * availability is checked before locking is engaged, so nobody can
 * be locked out of their own phone by a missing sensor.
 */

import { NativeModules } from 'react-native';

export type BiometricAvailability = {
  /** The prompt can be shown (biometric enrolled or credential set). */
  available: boolean;
  /** A biometric is enrolled on this device. */
  hasBiometric: boolean;
};

type BiometricsNative = {
  availability(): Promise<{
    available: boolean;
    hasBiometric: boolean;
    biometricStatus: number;
    eitherStatus: number;
  }>;
  authenticate(title: string, subtitle: string): Promise<boolean>;
};

function native(): BiometricsNative | undefined {
  return (NativeModules as Record<string, unknown> | undefined)?.[
    'EvorezBiometrics'
  ] as BiometricsNative | undefined;
}

export async function biometricAvailability(): Promise<BiometricAvailability> {
  const mod = native();
  if (!mod) return { available: false, hasBiometric: false };
  try {
    const result = await mod.availability();
    return {
      available: result?.available === true,
      hasBiometric: result?.hasBiometric === true,
    };
  } catch {
    return { available: false, hasBiometric: false };
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  BIOMETRICS_5: 'Unlock cancelled.',
  BIOMETRICS_13: 'Unlock cancelled.',
  BIOMETRICS_11: 'No biometric is set up on this phone.',
  BIOMETRICS_14: 'No device PIN, pattern, or password is set.',
  BIOMETRICS_7: 'Too many failed attempts — try again shortly.',
  BIOMETRICS_NO_ACTIVITY: 'The unlock prompt could not be shown.',
};

export class BiometricError extends Error {}

/**
 * Show the system unlock prompt. Resolves true on success; throws
 * BiometricError with a plain reason otherwise.
 */
export async function authenticateUnlock(): Promise<boolean> {
  const mod = native();
  if (!mod) {
    throw new BiometricError(
      'Biometric unlock is not available in this build.',
    );
  }
  try {
    return await mod.authenticate('Unlock Evorez Ai', 'Use your fingerprint, face, or device PIN');
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    const message =
      ERROR_MESSAGES[code] ??
      (err as Error)?.message ??
      'Unlock failed.';
    throw new BiometricError(message);
  }
}
