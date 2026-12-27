import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SETTINGS, type ChatSettings } from '../types';
import type { ModelEntry } from '../types';

const SETTINGS_KEY = 'phoneai.settings.v1';

export type ThemePreference = 'system' | 'light' | 'dark';

/**
 * Which material the chrome is made of.
 *
 * 'solid' is the plain surface. 'glass' is the iOS 26/27 material, where
 * the bar, the sheet and the composer float translucently over the
 * content.
 */
export type MaterialPreference = 'solid' | 'glass';

export type PersistedSettings = ChatSettings & {
  /** Catalog id of the model the user last used. */
  selectedModelId: string | null;
  /** Whether the agent may use network tools. */
  allowNetworkTools: boolean;
  /** Light / dark / follow the system. */
  theme: ThemePreference;
  /** Solid surfaces, or the translucent iOS material. */
  material: MaterialPreference;
  /** Models the user added themselves. */
  customModels: ModelEntry[];
};

export const DEFAULT_PERSISTED: PersistedSettings = {
  ...DEFAULT_SETTINGS,
  selectedModelId: null,
  allowNetworkTools: false,
  theme: 'system',
  material: 'solid',
  customModels: [],
};

export async function loadSettings(): Promise<PersistedSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PERSISTED };
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    return {
      ...DEFAULT_PERSISTED,
      ...parsed,
      // Clamp anything that may have been hand-edited or corrupted.
      temperature: clamp(parsed.temperature ?? DEFAULT_PERSISTED.temperature, 0, 2),
      topP: clamp(parsed.topP ?? DEFAULT_PERSISTED.topP, 0, 1),
      maxTokens: Math.round(
        clamp(parsed.maxTokens ?? DEFAULT_PERSISTED.maxTokens, 32, 4096),
      ),
      contextSize: Math.round(
        clamp(parsed.contextSize ?? DEFAULT_PERSISTED.contextSize, 512, 32768),
      ),
      threads: Math.round(clamp(parsed.threads ?? DEFAULT_PERSISTED.threads, 1, 16)),
      gpuLayers: Math.round(
        clamp(parsed.gpuLayers ?? DEFAULT_PERSISTED.gpuLayers, 0, 99),
      ),
      theme:
        parsed.theme === 'light' || parsed.theme === 'dark'
          ? parsed.theme
          : 'system',
      material:
        parsed.material === 'glass' || parsed.material === 'solid'
          ? parsed.material
          : 'solid',
      customModels: Array.isArray(parsed.customModels)
        ? parsed.customModels
        : [],
    };
  } catch {
    return { ...DEFAULT_PERSISTED };
  }
}

export async function saveSettings(settings: PersistedSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Persistence is best-effort; losing it should never crash the app.
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
