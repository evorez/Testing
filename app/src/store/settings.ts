import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SETTINGS, type ChatSettings } from '../types';
import type { ModelEntry } from '../types';
import type { DisclosureScope } from '../agent/quotes';
import { isChatMode, resolveMode } from '../agent/modes';
import {
  inferProfile,
  isPerfProfileId,
  type PerfProfileId,
} from '../llama/perfProfiles';
import {
  decryptSecret,
  encryptSecret,
  vaultAvailable,
} from '../llama/vault';

const SETTINGS_KEY = 'phoneai.settings.v1';
const MODEL_OVERRIDES_KEY = 'phoneai.modelOverrides.v1';
const VAULT_KEY = 'phoneai.vault.v1';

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
  /**
   * The cloud providers the user has set up.
   *
   * The key never leaves the device except to the provider it belongs to.
   * It is kept in the app's own storage, which is private to the app —
   * the same place the rest of the settings live.
   */
  cloudProviders: Record<string, CloudProviderSettings>;
  /**
   * Whether a message may be sent to a provider instead of staying on
   * this phone.
   *
   * On by default, because it can only ever matter once a provider has
   * been set up *and* a cloud model has been picked — and picking one
   * is a deliberate act. A model that lives on this phone never leaves
   * it whatever this says. Turn it off to keep the promise that
   * nothing leaves the device, even with a provider configured.
   */
  allowCloudModels: boolean;
  /**
   * Catalogue ids the person has favourited (V2 section 06).
   * Favourites surface in their own Hub section and at the top of
   * the chat model picker.
   */
  favoriteModelIds: string[];
  /**
   * Default minimal-disclosure scope for cloud sends (V2 section 12).
   * The preflight can widen it per send; the choice is remembered.
   */
  cloudScope: DisclosureScope;
  /** Block cloud sends to models not listed as free (V2 section 12). */
  freeModelsOnly: boolean;
  /** Estimated USD/day budget for cloud sends; 0 = no limit. */
  dailyLimitUsd: number;
  /**
   * Active performance profile (V2 section 08). Moving a perf
   * slider flips this to 'custom' — the label follows the values.
   */
  perfProfile: PerfProfileId;
  /**
   * Personal memory (V2 section 18). Off by default: when off,
   * nothing is remembered and nothing stored is ever sent.
   */
  memoryEnabled: boolean;
  /** Document whose passages retrieval may include (V2 section 19). */
  activeDocumentId: string | null;
  /** Read-aloud rate (V2 section 20); 1 = engine default speed. */
  ttsRate: number;
  /** Dictation/TTS locale preference, e.g. 'en-IN', 'hi-IN'. */
  voiceLocale: string;
  /** Chosen TTS voice id; null = engine default. */
  ttsVoiceId: string | null;
  /**
   * Hands-free conversation loop (036.2): replies are read aloud
   * and the next answer is captured by dictation. Off by default;
   * any manual stop/send/switch breaks the loop.
   */
  conversationMode: boolean;
  /**
   * Require biometric/device-credential unlock at launch (V2
   * section 25 / EV-REQ-041.1). Off unless the user turns it on;
   * only engages when the device can actually prompt.
   */
  biometricLock?: boolean;
  /** Active custom agent (V2 section 15); null = no agent. */
  activeAgentId: string | null;
};

export type CloudProviderSettings = {
  /** The API key. */
  apiKey: string;
  /** The base URL, when it has been changed from the default. */
  baseUrl?: string;
  /** The model the user picked on this provider. */
  model?: string;
};

export const DEFAULT_PERSISTED: PersistedSettings = {
  ...DEFAULT_SETTINGS,
  selectedModelId: null,
  allowNetworkTools: false,
  theme: 'system',
  material: 'solid',
  customModels: [],
  cloudProviders: {},
  allowCloudModels: true,
  favoriteModelIds: [],
  cloudScope: 'message-quote',
  freeModelsOnly: false,
  dailyLimitUsd: 0,
  perfProfile: 'balanced',
  activeAgentId: null,
  memoryEnabled: false,
  activeDocumentId: null,
  ttsRate: 1,
  voiceLocale: 'en-IN',
  ttsVoiceId: null,
  conversationMode: false,
  chatMode: 'chat',
  biometricLock: false,
};

export async function loadModelOverrides(): Promise<
  Record<string, import('../types').ModelSamplingOverride>
> {
  try {
    const raw = await AsyncStorage.getItem(MODEL_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, import('../types').ModelSamplingOverride> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || typeof v !== 'object') continue;
      const candidate = v as Record<string, unknown>;
      const override: import('../types').ModelSamplingOverride = {};
      if (typeof candidate.temperature === 'number') {
        override.temperature = candidate.temperature;
      }
      if (typeof candidate.topP === 'number') override.topP = candidate.topP;
      if (typeof candidate.maxTokens === 'number') {
        override.maxTokens = candidate.maxTokens;
      }
      if (Array.isArray(candidate.stopSequences)) {
        override.stopSequences = candidate.stopSequences.filter(
          (x): x is string => typeof x === 'string',
        );
      }
      out[k] = override;
    }
    return out;
  } catch {
    return {};
  }
}

export async function saveModelOverrides(
  overrides: Record<string, import('../types').ModelSamplingOverride>,
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      MODEL_OVERRIDES_KEY,
      JSON.stringify(overrides),
    );
  } catch {
    // ignore
  }
}

export async function loadSettings(): Promise<PersistedSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PERSISTED };
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    const loaded: PersistedSettings = {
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
      cloudProviders: readCloudProviders(parsed.cloudProviders),
      // Anything saved before this setting existed counts as "on".
      allowCloudModels: parsed.allowCloudModels !== false,
      favoriteModelIds: Array.isArray(parsed.favoriteModelIds)
        ? parsed.favoriteModelIds.filter(id => typeof id === 'string')
        : [],
      cloudScope:
        parsed.cloudScope === 'new-message' ||
        parsed.cloudScope === 'selected-history' ||
        parsed.cloudScope === 'full-thread'
          ? parsed.cloudScope
          : 'message-quote',
      // Saved before profiles existed: earn the name only on an
      // exact preset match, otherwise the honest label is Custom.
      perfProfile: isPerfProfileId(parsed.perfProfile)
        ? parsed.perfProfile
        : inferProfile({
            threads: Math.round(
              clamp(parsed.threads ?? DEFAULT_PERSISTED.threads, 1, 16),
            ),
            contextSize: Math.round(
              clamp(
                parsed.contextSize ?? DEFAULT_PERSISTED.contextSize,
                512,
                32768,
              ),
            ),
            maxTokens: Math.round(
              clamp(parsed.maxTokens ?? DEFAULT_PERSISTED.maxTokens, 32, 4096),
            ),
          }),
      // Modes (V2 section 13): explicit chatMode wins; legacy
      // agentMode booleans resolve to agent/chat so saved
      // behaviour survives the upgrade unchanged.
      chatMode: isChatMode(parsed.chatMode)
        ? parsed.chatMode
        : resolveMode({
            agentMode: parsed.agentMode === true,
          }),
      memoryEnabled: parsed.memoryEnabled === true,
      ttsRate: clamp(
        typeof parsed.ttsRate === 'number' ? parsed.ttsRate : 1,
        0.5,
        2,
      ),
      voiceLocale:
        typeof parsed.voiceLocale === 'string' && parsed.voiceLocale
          ? parsed.voiceLocale
          : 'en-IN',
      ttsVoiceId:
        typeof parsed.ttsVoiceId === 'string' ? parsed.ttsVoiceId : null,
      conversationMode: parsed.conversationMode === true,
      biometricLock: parsed.biometricLock === true,
      activeDocumentId:
        typeof parsed.activeDocumentId === 'string'
          ? parsed.activeDocumentId
          : null,
      activeAgentId:
        typeof parsed.activeAgentId === 'string' ? parsed.activeAgentId : null,
      freeModelsOnly: parsed.freeModelsOnly === true,
      dailyLimitUsd: clamp(
        typeof parsed.dailyLimitUsd === 'number'
          ? parsed.dailyLimitUsd
          : 0,
        0,
        1000,
      ),
    };

    // ── credential vault (EV-REQ-027) ──────────────────────────────
    // At rest, provider entries carry apiKey:'' plus baseUrl/model,
    // and the real keys live encrypted in the vault map. Rebuild
    // the in-memory providers (plaintext keys stay in RAM only,
    // which sending needs), preserving entries whose key decrypt
    // failed as keyless providers rather than dropping their
    // baseUrl/model. Legacy plaintext keys migrate on this load.
    try {
      const vaultRaw = await AsyncStorage.getItem(VAULT_KEY);
      const vaultMap: Record<string, unknown> = vaultRaw
        ? (JSON.parse(vaultRaw) as Record<string, unknown>)
        : {};
      const rawProviders = (parsed.cloudProviders ?? {}) as Record<
        string,
        Record<string, unknown>
      >;
      let needsMigration = false;
      for (const [id, entry] of Object.entries(rawProviders)) {
        if (!entry || typeof entry !== 'object') continue;
        const base: CloudProviderSettings = {
          apiKey: '',
          ...(typeof entry.baseUrl === 'string' && entry.baseUrl
            ? { baseUrl: entry.baseUrl }
            : {}),
          ...(typeof entry.model === 'string' && entry.model
            ? { model: entry.model }
            : {}),
        };
        let apiKey = typeof entry.apiKey === 'string' ? entry.apiKey : '';
        if (apiKey) {
          needsMigration = true;
        } else if (typeof vaultMap[id] === 'string') {
          try {
            apiKey = await decryptSecret(vaultMap[id] as string);
          } catch {
            apiKey = '';
          }
        } else if (loaded.cloudProviders[id]?.apiKey) {
          apiKey = loaded.cloudProviders[id].apiKey;
        }
        if (apiKey || base.baseUrl || base.model) {
          loaded.cloudProviders[id] = { ...base, apiKey };
        }
      }
      if (needsMigration) {
        // Rewrite at rest with the key encrypted; failure here
        // leaves the legacy plaintext in place for the next load.
        void saveSettings(loaded);
      }
    } catch {
      // Vault problems must never block settings from loading.
    }
    return loaded;
  } catch {
    return { ...DEFAULT_PERSISTED };
  }
}

export async function saveSettings(settings: PersistedSettings): Promise<void> {
  try {
    // Vault at rest (EV-REQ-027): when the Keystore is available,
    // provider keys are encrypted into the vault map and settings
    // JSON carries apiKey:''. In-memory settings keep the plaintext
    // keys (sending needs them). Without a vault this keeps the
    // previous behaviour — keys stay in app-private storage — and
    // the vault map is left untouched.
    let atRest: PersistedSettings = settings;
    if (await vaultAvailable()) {
      try {
        const cleaned: Record<string, CloudProviderSettings> = {};
        const vaultMap: Record<string, string> = {};
        for (const [id, provider] of Object.entries(
          settings.cloudProviders ?? {},
        )) {
          const apiKey = provider?.apiKey?.trim() ? provider.apiKey : '';
          if (apiKey) {
            vaultMap[id] = await encryptSecret(apiKey);
          }
          cleaned[id] = { ...provider, apiKey: '' };
        }
        atRest = { ...settings, cloudProviders: cleaned };
        await AsyncStorage.setItem(VAULT_KEY, JSON.stringify(vaultMap));
      } catch {
        atRest = settings;
      }
    }
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(atRest));
  } catch {
    // Persistence is best-effort; losing it should never crash the app.
  }
}

/**
 * The provider settings, kept to the three fields that matter.
 *
 * Anything else in the stored object is ignored: it may have been
 * hand-edited, or written by a version of the app that had more fields.
 */
function readCloudProviders(
  value: unknown,
): Record<string, CloudProviderSettings> {
  if (!value || typeof value !== 'object') return {};

  const out: Record<string, CloudProviderSettings> = {};

  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Partial<CloudProviderSettings>;
    const apiKey = typeof entry.apiKey === 'string' ? entry.apiKey : '';
    if (!apiKey) continue;
    out[id] = {
      apiKey,
      ...(typeof entry.baseUrl === 'string' && entry.baseUrl
        ? { baseUrl: entry.baseUrl }
        : {}),
      ...(typeof entry.model === 'string' && entry.model
        ? { model: entry.model }
        : {}),
    };
  }

  return out;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
