import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_SETTINGS,
  type AccentColorPreference,
  type ChatSettings,
  type FontScalePreference,
} from '../types';
import type { ModelEntry } from '../types';
import type { DisclosureScope } from '../agent/quotes';
import { isChatMode, resolveMode } from '../agent/modes';
import {
  migrateStoredProfile,
  type PerfProfileId,
} from '../llama/perfProfiles';
import {
  decryptSecret,
  encryptSecret,
  isAndroidPlatform,
  isSecureStorageAvailable,
} from './secureStorage';

const SETTINGS_KEY = 'phoneai.settings.v1';

export type WelcomeChoice = 'local' | 'api' | 'both';

export type ThemePreference = 'system' | 'light' | 'dark';

/** Normalize preferences saved by older versions of the app. */
function normalizeThemePreference(value: unknown): ThemePreference {
  if (value === 'light' || value === 'porcelain') return 'light';
  if (value === 'dark' || value === 'amoled' || value === 'midnight') {
    return 'dark';
  }
  // Aurora followed the system appearance; keep that behavior without
  // exposing the removed preset in Settings.
  return 'system';
}

/** Appearance and Material are independent persisted axes (V2 §22). */
export type MaterialPreference = 'solid' | 'glass';

export type PersistedSettings = ChatSettings & {
  /** Catalog id of the model the user last used. */
  selectedModelId: string | null;
  /** Whether the agent may use network tools. */
  allowNetworkTools: boolean;
  /** Light / dark / follow the system. */
  theme: ThemePreference;
  /** Accent palette used by filled controls, selection and focus states. */
  accentColor: AccentColorPreference;
  /** Bounded text scaling for reading and settings surfaces. */
  fontScale: FontScalePreference;
  /** Solid or Liquid Glass chrome, independently of appearance. */
  material: MaterialPreference;
  /** Disable non-essential motion and use opaque chrome. */
  reduceMotion: boolean;
  /** Force the low-performance opaque fallback, including Aurora. */
  lowPerformance: boolean;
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
  /** Maximum model-download rate in bytes/second; 0 = unlimited. */
  downloadSpeedLimitBps: number;
  /** Network policy for model transfers (V2 section 07). */
  downloadNetworkPolicy: import('../llama/downloadPolicy').DownloadNetworkPolicy;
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
  /** Active custom agent (V2 section 15); null = no agent. */
  activeAgentId: string | null;
  /** Model pinned across new chats; null means use the ordinary default. */
  pinnedModelId: string | null;
  /** Exact conversation to restore on the next cold start. */
  lastConversationId: string | null;
  /** First-run choice; null means the welcome has not been answered. */
  welcomeChoice: WelcomeChoice | null;
  /** Whether the skippable welcome has been completed or dismissed. */
  welcomeCompleted: boolean;
};

export type CloudProviderSettings = {
  /** Decrypted key for the current session. Never persist it on Android. */
  apiKey: string;
  /** Keystore-encrypted value persisted alongside the provider record. */
  apiKeyEncrypted?: string;
  /** The saved cipher could not be decrypted; re-enter the key. */
  apiKeyError?: boolean;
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
  accentColor: 'indigo',
  fontScale: 'default',
  material: 'solid',
  reduceMotion: false,
  lowPerformance: false,
  customModels: [],
  cloudProviders: {},
  allowCloudModels: true,
  favoriteModelIds: [],
  cloudScope: 'message-quote',
  freeModelsOnly: false,
  dailyLimitUsd: 0,
  downloadSpeedLimitBps: 0,
  downloadNetworkPolicy: 'any',
  perfProfile: 'default',
  activeAgentId: null,
  memoryEnabled: false,
  activeDocumentId: null,
  ttsRate: 1,
  voiceLocale: 'en-IN',
  ttsVoiceId: null,
  chatMode: 'chat',
  pinnedModelId: null,
  lastConversationId: null,
  welcomeChoice: null,
  welcomeCompleted: false,
};

type ProviderReadResult = {
  providers: Record<string, CloudProviderSettings>;
  /** A legacy credential could not be migrated without risking data loss. */
  preserveStoredRecord: boolean;
};

/**
 * Settings written before the welcome flow existed have no welcome flags.
 * Existing conversations are evidence of a returning user, so do not show
 * that user the first-run choice again. An explicit skip/choice still wins.
 */
export function migrateReturningWelcome(
  settings: PersistedSettings,
  conversationCount: number,
): PersistedSettings {
  if (
    conversationCount > 0 &&
    !settings.welcomeCompleted &&
    settings.welcomeChoice === null
  ) {
    return { ...settings, welcomeCompleted: true };
  }
  return settings;
}

export async function loadSettings(): Promise<PersistedSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PERSISTED };
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    const providerRead = await readCloudProviders(parsed.cloudProviders);
    const next: PersistedSettings = {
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
      theme: normalizeThemePreference(parsed.theme),
      accentColor: [
        'blue',
        'violet',
        'green',
      ].includes(parsed.accentColor ?? '')
        ? (parsed.accentColor as AccentColorPreference)
        : 'indigo',
      fontScale: ['large', 'extra-large'].includes(parsed.fontScale ?? '')
        ? (parsed.fontScale as FontScalePreference)
        : 'default',
      // Material is independent of the light/dark appearance. Keep a
      // saved glass choice; low-performance/reduce-motion provides the
      // opaque fallback without rewriting the user's preference.
      material: parsed.material === 'glass' ? 'glass' : 'solid',
      reduceMotion: parsed.reduceMotion === true,
      lowPerformance: parsed.lowPerformance === true,
      customModels: Array.isArray(parsed.customModels)
        ? parsed.customModels
        : [],
      cloudProviders: providerRead.providers,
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
      // Migrate profile labels without rewriting numeric preferences.
      // Legacy Balanced maps to Default only when its exact preset is
      // present; legacy Maximum becomes an honest Custom state.
      perfProfile: migrateStoredProfile(parsed.perfProfile, {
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
      activeDocumentId:
        typeof parsed.activeDocumentId === 'string'
          ? parsed.activeDocumentId
          : null,
      activeAgentId:
        typeof parsed.activeAgentId === 'string' ? parsed.activeAgentId : null,
      pinnedModelId:
        typeof parsed.pinnedModelId === 'string' ? parsed.pinnedModelId : null,
      lastConversationId:
        typeof parsed.lastConversationId === 'string'
          ? parsed.lastConversationId
          : null,
      welcomeChoice:
        parsed.welcomeChoice === 'local' ||
        parsed.welcomeChoice === 'api' ||
        parsed.welcomeChoice === 'both'
          ? parsed.welcomeChoice
          : null,
      welcomeCompleted: parsed.welcomeCompleted === true,
      freeModelsOnly: parsed.freeModelsOnly === true,
      dailyLimitUsd: clamp(
        typeof parsed.dailyLimitUsd === 'number'
          ? parsed.dailyLimitUsd
          : 0,
        0,
        1000,
      ),
      downloadSpeedLimitBps: Math.round(
        clamp(
          typeof parsed.downloadSpeedLimitBps === 'number'
            ? parsed.downloadSpeedLimitBps
            : 0,
          0,
          100 * 1024 * 1024,
        ),
      ),
      downloadNetworkPolicy:
        parsed.downloadNetworkPolicy === 'wifi-only' ||
        parsed.downloadNetworkPolicy === 'ask-mobile'
          ? parsed.downloadNetworkPolicy
          : 'any',
    };
    if (isAndroidPlatform && !providerRead.preserveStoredRecord) {
      // Persist a decrypted/migrated record immediately so legacy
      // plaintext does not remain in AsyncStorage after startup. If a
      // legacy key could not be migrated, leave the original record
      // untouched: it may be the only copy of that credential.
      await saveSettings(next);
    }
    return next;
  } catch {
    return { ...DEFAULT_PERSISTED };
  }
}

export async function saveSettings(
  settings: PersistedSettings,
  onEncryptionErrors?: (providerIds: string[]) => void,
): Promise<void> {
  const encryptionErrors: string[] = [];
  try {
    const secure = isSecureStorageAvailable;
    const secureRequired = isAndroidPlatform;
    const cloudProviders: Record<string, CloudProviderSettings> = {};
    let storedProviders: Record<string, Partial<CloudProviderSettings>> = {};

    // A provider whose key needs re-authorization may still have the only
    // copy of its credential in the existing record. Read that record before
    // writing so an unrelated settings update cannot erase it. An explicit
    // clear/remove is different: those paths do not set apiKeyError and are
    // still allowed to delete the credential.
    if (secureRequired) {
      const storedRaw = await AsyncStorage.getItem(SETTINGS_KEY);
      if (storedRaw) {
        try {
          const stored = JSON.parse(storedRaw) as {
            cloudProviders?: unknown;
          };
          if (stored.cloudProviders && typeof stored.cloudProviders === 'object') {
            storedProviders = stored.cloudProviders as Record<
              string,
              Partial<CloudProviderSettings>
            >;
          }
        } catch {
          // The normal write below remains best-effort. A malformed record
          // has no trustworthy credential fields to merge.
        }
      }
    }

    for (const [id, provider] of Object.entries(settings.cloudProviders ?? {})) {
      const apiKey = typeof provider.apiKey === 'string' ? provider.apiKey : '';
      let encrypted = provider.apiKeyEncrypted;
      let apiKeyError = provider.apiKeyError === true;
      const stored = storedProviders[id];
      const storedPlaintext =
        typeof stored?.apiKey === 'string' ? stored.apiKey : '';
      const storedEncrypted =
        typeof stored?.apiKeyEncrypted === 'string'
          ? stored.apiKeyEncrypted
          : '';
      const hasStoredCredential = Boolean(storedPlaintext || storedEncrypted);
      let preserveStoredCredential = false;

      if (apiKey) {
        if (secureRequired) {
          const nextEncrypted = secure ? await encryptSecret(apiKey) : null;
          if (nextEncrypted) {
            encrypted = nextEncrypted;
            apiKeyError = false;
          } else {
            // Never write a plaintext key when Keystore is unavailable.
            // Keep an explicit error so the provider needs attention, but
            // retain any older credential that this write cannot replace.
            encrypted = undefined;
            apiKeyError = true;
            encryptionErrors.push(id);
            preserveStoredCredential = hasStoredCredential;
          }
        } else {
          // The JS/test fallback preserves compatibility on platforms
          // without the native Keystore bridge.
          encrypted = undefined;
          apiKeyError = false;
        }
      } else if (encrypted && secureRequired) {
        // Do not discard an unreadable saved cipher during an unrelated
        // settings write. The UI will ask for the key to be re-entered.
        apiKeyError = true;
      } else if (!apiKeyError) {
        // An empty, healthy key means the person cleared the provider.
        encrypted = undefined;
      }

      // loadSettings() can return an error record after a failed legacy
      // migration. It deliberately has no ciphertext yet; preserve the old
      // record rather than turning that error into data loss on a later save.
      if (secureRequired && apiKeyError && !apiKey && hasStoredCredential) {
        preserveStoredCredential = true;
      }

      if (preserveStoredCredential) {
        if (!encrypted && apiKeyError && !encryptionErrors.includes(id)) {
          encryptionErrors.push(id);
        }
        cloudProviders[id] = {
          // This is the pre-existing record, not a new plaintext fallback.
          // Keeping it unchanged is safer than deleting the only credential.
          apiKey: storedPlaintext,
          ...(storedEncrypted ? { apiKeyEncrypted: storedEncrypted } : {}),
          ...(apiKeyError ? { apiKeyError: true } : {}),
          ...(typeof provider.baseUrl === 'string' && provider.baseUrl
            ? { baseUrl: provider.baseUrl }
            : {}),
          ...(typeof provider.model === 'string' && provider.model
            ? { model: provider.model }
            : {}),
        };
        continue;
      }

      cloudProviders[id] = {
        // Android never persists a newly entered apiKey, even when encryption
        // fails. Existing credentials are handled by the branch above.
        apiKey: secureRequired ? '' : apiKey,
        ...(encrypted ? { apiKeyEncrypted: encrypted } : {}),
        ...(apiKeyError ? { apiKeyError: true } : {}),
        ...(typeof provider.baseUrl === 'string' && provider.baseUrl
          ? { baseUrl: provider.baseUrl }
          : {}),
        ...(typeof provider.model === 'string' && provider.model
          ? { model: provider.model }
          : {}),
      };
    }

    await AsyncStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ ...settings, cloudProviders }),
    );
    if (encryptionErrors.length) onEncryptionErrors?.(encryptionErrors);
  } catch {
    // Persistence is best-effort; losing it should never crash the app.
    // In particular, do not retry by writing the original plaintext record.
    if (encryptionErrors.length) onEncryptionErrors?.(encryptionErrors);
  }
}

/**
 * The provider settings, kept to the three fields that matter.
 *
 * Anything else in the stored object is ignored: it may have been
 * hand-edited, or written by a version of the app that had more fields.
 */
async function readCloudProviders(
  value: unknown,
): Promise<ProviderReadResult> {
  if (!value || typeof value !== 'object') {
    return { providers: {}, preserveStoredRecord: false };
  }

  const out: Record<string, CloudProviderSettings> = {};
  const secure = isSecureStorageAvailable;
  const secureRequired = isAndroidPlatform;
  let preserveStoredRecord = false;

  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Partial<CloudProviderSettings>;
    const savedPlaintext = typeof entry.apiKey === 'string' ? entry.apiKey : '';
    let encrypted =
      typeof entry.apiKeyEncrypted === 'string' ? entry.apiKeyEncrypted : '';
    let decrypted = '';
    let apiKeyError = entry.apiKeyError === true;

    // On Android an encrypted value is authoritative. A plaintext value
    // beside it is legacy data and must never be used as a fallback.
    if (encrypted) {
      const decoded = secure ? await decryptSecret(encrypted) : null;
      if (decoded) {
        decrypted = decoded;
        apiKeyError = false;
      } else if (secureRequired) {
        decrypted = '';
        apiKeyError = true;
        if (savedPlaintext || encrypted) {
          // Do not overwrite a record containing the only credential when
          // its existing cipher cannot be read. Re-authorization is required.
          preserveStoredRecord = true;
        }
      } else if (savedPlaintext) {
        // Non-Android/test builds retain the legacy plaintext fallback.
        decrypted = savedPlaintext;
        apiKeyError = false;
      } else {
        apiKeyError = true;
      }
    } else if (savedPlaintext) {
      if (secureRequired) {
        // Migrate a legacy plaintext key immediately. If encryption is
        // unavailable, do not keep using or persisting it as a fallback.
        const migrated = secure ? await encryptSecret(savedPlaintext) : null;
        if (migrated) {
          decrypted = savedPlaintext;
          encrypted = migrated;
          apiKeyError = false;
        } else {
          decrypted = '';
          apiKeyError = true;
          // Keep the original record when migration is impossible. The UI
          // exposes apiKeyError so the person can re-enter the key.
          preserveStoredRecord = true;
        }
      } else {
        decrypted = savedPlaintext;
        apiKeyError = false;
      }
    } else if (apiKeyError) {
      // Preserve an explicit error record even without a usable key.
      decrypted = '';
    } else {
      continue;
    }

    if (!decrypted && !encrypted && !apiKeyError) continue;
    out[id] = {
      apiKey: decrypted,
      ...(encrypted ? { apiKeyEncrypted: encrypted } : {}),
      ...(apiKeyError ? { apiKeyError: true } : {}),
      ...(typeof entry.baseUrl === 'string' && entry.baseUrl
        ? { baseUrl: entry.baseUrl }
        : {}),
      ...(typeof entry.model === 'string' && entry.model
        ? { model: entry.model }
        : {}),
    };
  }

  return { providers: out, preserveStoredRecord };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
