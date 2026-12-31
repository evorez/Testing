import { keepLocalCopy, pick } from '@react-native-documents/picker';
import * as fs from '../llama/fs';
import { isChatMode } from '../agent/modes';
import { isValidPreset, type AgentPreset } from './agents';
import {
  migrateConversation,
  type Conversation,
} from './conversations';
import type { StoredDocument } from './documents';
import type { MemoryEntry } from './memory';
import type { Project } from './projects';
import {
  DEFAULT_PERSISTED,
  type PersistedSettings,
} from './settings';
import {
  decryptSecret,
  encryptSecret,
  isSecureStorageAvailable,
} from './secureStorage';

export const BACKUP_FORMAT = 'evorez-backup' as const;
export const BACKUP_ENVELOPE_FORMAT = 'evorez-encrypted-backup' as const;
export const BACKUP_VERSION = 1 as const;
export const BACKUP_DIR = `${fs.DocumentDirectoryPath}/backups`;
export const MAX_BACKUP_BYTES = 8 * 1024 * 1024;

/**
 * A backup contains local user data, not a cloud credential vault.
 * Settings are allowlisted rather than spread: a future or malicious field
 * such as cloudProviders/apiKey can never slip into an exported file.
 */
export type EvorezBackup = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: number;
  settings: Partial<PersistedSettings>;
  conversations: Conversation[];
  projects: Project[];
  agents: AgentPreset[];
  memories: MemoryEntry[];
  documents: StoredDocument[];
};

export type BackupSource = {
  settings: PersistedSettings;
  conversations: Conversation[];
  projects: Project[];
  agents: AgentPreset[];
  memories: MemoryEntry[];
  documents: StoredDocument[];
};

export type BackupImportResult =
  | { ok: true; backup: EvorezBackup }
  | { ok: false; error: string };

const SAFE_SETTING_KEYS = [
  'systemPrompt',
  'temperature',
  'topP',
  'maxTokens',
  'contextSize',
  'threads',
  'gpuLayers',
  'agentMode',
  'chatMode',
  'enableThinking',
  'selectedModelId',
  'allowNetworkTools',
  'theme',
  'accentColor',
  'fontScale',
  'material',
  'reduceMotion',
  'lowPerformance',
  'allowCloudModels',
  'favoriteModelIds',
  'cloudScope',
  'freeModelsOnly',
  'dailyLimitUsd',
  'downloadSpeedLimitBps',
  'downloadNetworkPolicy',
  'perfProfile',
  'memoryEnabled',
  'activeDocumentId',
  'ttsRate',
  'voiceLocale',
  'ttsVoiceId',
  'activeAgentId',
  'pinnedModelId',
  'welcomeChoice',
  'welcomeCompleted',
] as const;

type SafeSettingKey = (typeof SAFE_SETTING_KEYS)[number];

const NUMBER_RANGES: Partial<Record<SafeSettingKey, [number, number]>> = {
  temperature: [0, 2],
  topP: [0, 1],
  maxTokens: [32, 4096],
  contextSize: [512, 32768],
  threads: [1, 16],
  gpuLayers: [0, 99],
  dailyLimitUsd: [0, 100000],
  downloadSpeedLimitBps: [0, 100 * 1024 * 1024],
  ttsRate: [0.5, 2],
};

const NULLABLE_STRING_KEYS = new Set<SafeSettingKey>([
  'selectedModelId',
  'activeDocumentId',
  'ttsVoiceId',
  'activeAgentId',
  'pinnedModelId',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

const FORBIDDEN_CREDENTIAL_KEYS = new Set([
  'apikey',
  'apikeyencrypted',
  'password',
  'passwd',
  'secret',
  'secrets',
  'credential',
  'credentials',
  'authorization',
  'auth',
  'accesstoken',
  'refreshtoken',
  'token',
  'bearer',
  'cloudproviders',
  'privatekey',
  'clientsecret',
]);

/**
 * Reject credential-shaped object keys anywhere in a payload, including
 * unknown extension fields on agents, messages and documents. Token usage
 * fields such as promptTokens are intentionally not matched.
 */
export function assertNoCredentialKeys(
  value: unknown,
  seen = new WeakSet<object>(),
): void {
  if (!value || typeof value !== 'object') return;
  if (seen.has(value)) throw new Error('Backup contains a cyclic value.');
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) assertNoCredentialKeys(item, seen);
    seen.delete(value);
    return;
  }
  if (!isRecord(value)) {
    seen.delete(value);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (FORBIDDEN_CREDENTIAL_KEYS.has(normalized)) {
      throw new Error(`Backup contains a credential field: ${key}.`);
    }
    assertNoCredentialKeys(child, seen);
  }
  seen.delete(value);
}

function safeSettings(source: PersistedSettings): Partial<PersistedSettings> {
  const result: Partial<PersistedSettings> = {};
  for (const key of SAFE_SETTING_KEYS) {
    const value = source[key];
    if (value !== undefined) {
      Object.assign(result, { [key]: value });
    }
  }
  return result;
}

export function createBackup(source: BackupSource): EvorezBackup {
  const backup: EvorezBackup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: Date.now(),
    settings: safeSettings(source.settings),
    conversations: source.conversations,
    projects: source.projects,
    agents: source.agents,
    memories: source.memories,
    documents: source.documents,
  };
  assertNoCredentialKeys(backup);
  return backup;
}

export function serializeBackup(backup: EvorezBackup): string {
  // Recreate the allowlist at the serialization boundary too. Callers may
  // construct a backup object themselves in tests or future screens.
  const settings = safeSettings(backup.settings as PersistedSettings);
  const output = { ...backup, settings };
  assertNoCredentialKeys(output);
  return JSON.stringify(output, null, 2);
}

function validateSettings(value: unknown): Partial<PersistedSettings> {
  if (!isRecord(value)) throw new Error('Backup settings must be an object.');
  const result: Partial<PersistedSettings> = {};
  for (const [key, settingValue] of Object.entries(value)) {
    if (!(SAFE_SETTING_KEYS as readonly string[]).includes(key)) {
      throw new Error(`Backup contains a non-backup settings field: ${key}.`);
    }
    const safeKey = key as SafeSettingKey;
    const fallback = DEFAULT_PERSISTED[safeKey];
    if (settingValue === undefined) continue;
    if (NULLABLE_STRING_KEYS.has(safeKey)) {
      if (settingValue !== null && typeof settingValue !== 'string') {
        throw new Error(`Backup setting ${key} must be text or null.`);
      }
    } else if (typeof fallback === 'boolean') {
      if (typeof settingValue !== 'boolean') {
        throw new Error(`Backup setting ${key} must be on or off.`);
      }
    } else if (typeof fallback === 'number') {
      if (typeof settingValue !== 'number' || !Number.isFinite(settingValue)) {
        throw new Error(`Backup setting ${key} must be a finite number.`);
      }
      const range = NUMBER_RANGES[safeKey];
      if (range && (settingValue < range[0] || settingValue > range[1])) {
        throw new Error(`Backup setting ${key} is outside the supported range.`);
      }
    } else if (Array.isArray(fallback)) {
      if (
        !Array.isArray(settingValue) ||
        !settingValue.every(item => typeof item === 'string')
      ) {
        throw new Error(`Backup setting ${key} must be a list of ids.`);
      }
    } else if (typeof fallback === 'string') {
      if (typeof settingValue !== 'string') {
        throw new Error(`Backup setting ${key} must be text.`);
      }
    }
    if (key === 'theme' && !['system', 'light', 'dark'].includes(settingValue as string)) {
      throw new Error('Backup has an unsupported theme.');
    }
    if (
      key === 'accentColor' &&
      !['indigo', 'blue', 'violet', 'green'].includes(settingValue as string)
    ) {
      throw new Error('Backup has an unsupported accent color.');
    }
    if (
      key === 'fontScale' &&
      !['default', 'large', 'extra-large'].includes(settingValue as string)
    ) {
      throw new Error('Backup has an unsupported text size.');
    }
    if (key === 'material' && !['solid', 'glass'].includes(settingValue as string)) {
      throw new Error('Backup has an unsupported material.');
    }
    if (
      key === 'cloudScope' &&
      !['message-quote', 'new-message', 'selected-history', 'full-thread'].includes(
        settingValue as string,
      )
    ) {
      throw new Error('Backup has an unsupported cloud disclosure scope.');
    }
    if (
      key === 'downloadNetworkPolicy' &&
      !['any', 'ask-mobile', 'wifi-only'].includes(settingValue as string)
    ) {
      throw new Error('Backup has an unsupported download network policy.');
    }
    if (
      key === 'perfProfile' &&
      !['battery-saver', 'default', 'performance', 'custom'].includes(
        settingValue as string,
      )
    ) {
      throw new Error('Backup has an unsupported performance profile.');
    }
    if (key === 'chatMode' && !isChatMode(settingValue)) {
      throw new Error('Backup has an unsupported chat mode.');
    }
    if (
      key === 'welcomeChoice' &&
      settingValue !== null &&
      !['local', 'api', 'both'].includes(settingValue as string)
    ) {
      throw new Error('Backup has an unsupported welcome choice.');
    }
    Object.assign(result, { [key]: settingValue });
  }
  return result;
}

function validateProjects(value: unknown): Project[] {
  if (!Array.isArray(value) || value.length > 50) {
    throw new Error('Backup projects are invalid.');
  }
  return value.map(project => {
    if (
      !isRecord(project) ||
      typeof project.id !== 'string' ||
      typeof project.name !== 'string' ||
      typeof project.createdAt !== 'number'
    ) {
      throw new Error('Backup contains an invalid project.');
    }
    return project as unknown as Project;
  });
}

function validateMemories(value: unknown): MemoryEntry[] {
  if (!Array.isArray(value) || value.length > 200) {
    throw new Error('Backup memories are invalid.');
  }
  return value.map(memory => {
    if (
      !isRecord(memory) ||
      typeof memory.id !== 'string' ||
      typeof memory.text !== 'string' ||
      !['global', 'project', 'agent'].includes(memory.scope as string) ||
      typeof memory.createdAt !== 'number'
    ) {
      throw new Error('Backup contains an invalid memory.');
    }
    return memory as unknown as MemoryEntry;
  });
}

function validateDocuments(value: unknown): StoredDocument[] {
  if (!Array.isArray(value) || value.length > 8) {
    throw new Error('Backup documents are invalid.');
  }
  return value.map(document => {
    if (
      !isRecord(document) ||
      typeof document.id !== 'string' ||
      typeof document.name !== 'string' ||
      typeof document.createdAt !== 'number' ||
      typeof document.textLength !== 'number' ||
      !Array.isArray(document.chunks) ||
      !document.chunks.every(
        chunk =>
          isRecord(chunk) &&
          typeof chunk.index === 'number' &&
          typeof chunk.text === 'string' &&
          typeof chunk.startChar === 'number' &&
          typeof chunk.endChar === 'number',
      )
    ) {
      throw new Error('Backup contains an invalid document.');
    }
    return document as unknown as StoredDocument;
  });
}

/** Validate before returning a draft; this function never writes storage. */
export function parseBackup(raw: string): EvorezBackup {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  if (!isRecord(value)) throw new Error('The selected file is not a backup.');
  if (value.format !== BACKUP_FORMAT || value.version !== BACKUP_VERSION) {
    throw new Error('This backup format is not supported by this version.');
  }
  if (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt)) {
    throw new Error('Backup has an invalid creation time.');
  }
  if (!Array.isArray(value.conversations) || value.conversations.length > 100) {
    throw new Error('Backup conversations are invalid.');
  }
  const conversations = value.conversations.map(conversation => {
    const migrated = migrateConversation(conversation);
    if (!migrated) throw new Error('Backup contains an invalid conversation.');
    for (const message of migrated.messages) {
      if (
        !isRecord(message) ||
        typeof message.id !== 'string' ||
        !['system', 'user', 'assistant', 'tool'].includes(message.role as string) ||
        typeof message.content !== 'string' ||
        (message.createdAt !== undefined &&
          typeof message.createdAt !== 'number')
      ) {
        throw new Error('Backup contains an invalid conversation message.');
      }
    }
    return migrated;
  });
  if (!Array.isArray(value.agents) || value.agents.length > 24) {
    throw new Error('Backup agents are invalid.');
  }
  if (!value.agents.every(agent => isValidPreset(agent))) {
    throw new Error('Backup contains an invalid agent definition.');
  }
  const settings = validateSettings(value.settings);
  assertNoCredentialKeys(value);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: value.createdAt,
    settings,
    conversations,
    projects: validateProjects(value.projects),
    agents: value.agents as AgentPreset[],
    memories: validateMemories(value.memories),
    documents: validateDocuments(value.documents),
  };
}

type BackupEnvelope = {
  format: typeof BACKUP_ENVELOPE_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: number;
  payload: string;
};

function isBackupEnvelope(value: unknown): value is BackupEnvelope {
  return (
    isRecord(value) &&
    value.format === BACKUP_ENVELOPE_FORMAT &&
    value.version === BACKUP_VERSION &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    typeof value.payload === 'string' &&
    value.payload.length > 0
  );
}

/**
 * Read only an encrypted file envelope. Plaintext JSON is still useful to
 * the internal restore validator, but it is never accepted as an imported
 * backup: doing so would disclose private conversations and documents.
 */
export async function parseBackupFile(raw: string): Promise<EvorezBackup> {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    // Keep the established, useful validation error for malformed input.
    return parseBackup(raw);
  }

  if (isBackupEnvelope(value)) {
    if (!isSecureStorageAvailable) {
      throw new Error(
        'This encrypted backup needs Android Keystore security, which is not available on this device.',
      );
    }
    const decrypted = await decryptSecret(value.payload);
    if (!decrypted) {
      throw new Error(
        'The encrypted backup could not be decrypted. It may belong to a different device or Keystore.',
      );
    }
    return parseBackup(decrypted);
  }

  if (isRecord(value) && value.format === BACKUP_FORMAT) {
    throw new Error(
      'Unencrypted backups are not accepted. Export a new encrypted backup from this app.',
    );
  }
  return parseBackup(raw);
}

/**
 * Encrypt the complete backup before writing anything. Android's Keystore
 * bridge uses AES-GCM with a fresh IV; there is deliberately no plaintext
 * fallback when secure storage is unavailable or encryption fails.
 */
export async function writeBackup(backup: EvorezBackup): Promise<string> {
  if (!isSecureStorageAvailable) {
    throw new Error(
      'Encrypted backups require Android Keystore security. No unencrypted backup was written.',
    );
  }
  const payload = await encryptSecret(serializeBackup(backup));
  if (!payload) {
    throw new Error(
      'The backup could not be encrypted. No unencrypted backup was written.',
    );
  }
  const envelope: BackupEnvelope = {
    format: BACKUP_ENVELOPE_FORMAT,
    version: BACKUP_VERSION,
    createdAt: backup.createdAt,
    payload,
  };
  try {
    await fs.mkdir(BACKUP_DIR);
  } catch {
    // The write below is the real check for an existing directory.
  }
  const path = `${BACKUP_DIR}/evorez-backup-${backup.createdAt}.json`;
  await fs.writeFile(path, JSON.stringify(envelope, null, 2));
  return path;
}

/** Pick, copy, validate and remove the temporary import copy. */
export async function importBackupFile(): Promise<BackupImportResult> {
  let temporaryPath: string | null = null;
  try {
    const [file] = await pick({
      type: ['application/json', 'text/plain', '*/*'],
      mode: 'import',
      allowMultiSelection: false,
    });
    if (!file) return { ok: false, error: 'No backup was selected.' };
    const copies = await keepLocalCopy({
      files: [
        {
          uri: file.uri,
          fileName: file.name ?? 'evorez-backup.json',
          ...(file.convertibleToMimeTypes?.[0]?.mimeType
            ? { convertVirtualFileToType: file.convertibleToMimeTypes[0].mimeType }
            : {}),
        },
      ],
      destination: 'cachesDirectory',
    });
    const copy = copies[0];
    if (copy.status !== 'success') {
      return {
        ok: false,
        error: copy.copyError ?? 'The selected backup could not be read.',
      };
    }
    temporaryPath = copy.localUri;
    const info = await fs.stat(temporaryPath);
    if (info.size > MAX_BACKUP_BYTES) {
      return { ok: false, error: 'That backup is too large to import safely.' };
    }
    const raw = await fs.readFile(temporaryPath, 'utf8');
    return { ok: true, backup: await parseBackupFile(raw) };
  } catch (error) {
    return {
      ok: false,
      error: (error as Error).message || 'The backup could not be imported.',
    };
  } finally {
    if (temporaryPath) {
      try {
        await fs.unlink(temporaryPath);
      } catch {
        // The imported copy is only a cache; validation has already finished.
      }
    }
  }
}
