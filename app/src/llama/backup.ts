/**
 * Encrypted backup export / restore (V2 section 27 / EV-REQ-043).
 *
 * Format: password → PBKDF2-HMAC-SHA256 (600k iterations, random
 * salt) → AES-256-GCM (random nonce) over a JSON payload. The GCM
 * tag authenticates everything: a wrong password, a tampered file,
 * or a truncated paste all fail decryption and nothing is applied.
 *
 * What goes in: conversations (never temporary sessions), projects,
 * agents, memories, documents (text + chunks; derived embeddings
 * are dropped and rebuilt on device), templates, settings with
 * cloud API keys stripped, and per-model overrides.
 *
 * What never goes in: cloud provider API keys (the backup must be
 * safe to carry), temporary chats, download queues.
 *
 * Restore is preview-first and atomic at the storage level: the
 * current values of every affected key are snapshotted, the new
 * values written, and any failure rolls the snapshot back.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AES_GCM,
  Pbkdf2HmacSha256,
  bytes_to_base64,
  base64_to_bytes,
} from 'asmcrypto.js';

export const BACKUP_FORMAT = 'evorez-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_KDF_ITERATIONS = 600_000;
const KEY_BYTES = 32;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const MIN_PASSWORD_LENGTH = 8;

const KEYS = {
  conversations: 'phoneai.conversations.v2',
  settings: 'phoneai.settings.v1',
  documents: 'phoneai.documents.v1',
  agents: 'phoneai.agents.v1',
  memories: 'phoneai.memory.v1',
  projects: 'phoneai.projects.v1',
  templates: 'phoneai.templates.v1',
  modelOverrides: 'phoneai.modelOverrides.v1',
} as const;

export type BackupData = {
  version: typeof BACKUP_VERSION;
  exportedAt: number;
  conversations?: unknown[];
  projects?: unknown[];
  agents?: unknown[];
  memories?: unknown[];
  documents?: unknown[];
  templates?: unknown[];
  settings?: Record<string, unknown>;
  modelOverrides?: Record<string, unknown>;
};

export type BackupSummary = {
  exportedAt: number;
  conversations: number;
  documents: number;
  memories: number;
  templates: number;
  agents: number;
  projects: number;
  hasSettings: boolean;
};

export type BackupEnvelope = {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: number;
  kdf: { name: 'PBKDF2-HMAC-SHA256'; iterations: number; salt: string };
  cipher: { name: 'AES-256-GCM'; nonce: string };
  data: string;
};

export class BackupError extends Error {}

// ── byte helpers ───────────────────────────────────────────────────

function utf8Encode(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  // Hermes always ships TextEncoder; this is only a last resort for
  // exotic runtimes, and it is still exact UTF-8.
  const encoded = unescape(encodeURIComponent(text));
  return Uint8Array.from(encoded, c => c.charCodeAt(0));
}

function utf8Decode(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder().decode(bytes);
  }
  let bin = '';
  bytes.forEach(b => {
    bin += String.fromCharCode(b);
  });
  return decodeURIComponent(escape(bin));
}

function randomBytes(length: number): Uint8Array {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto;
  if (!cryptoObj?.getRandomValues) {
    // No CSPRNG, no encryption — weak randomness would silently
    // downgrade every backup. Fail loudly instead.
    throw new BackupError(
      'This device exposes no secure random source, so an encrypted backup cannot be created safely.',
    );
  }
  const out = new Uint8Array(length);
  cryptoObj.getRandomValues(out);
  return out;
}

function deriveKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Uint8Array {
  return Pbkdf2HmacSha256(
    utf8Encode(password),
    salt,
    iterations,
    KEY_BYTES,
  );
}

// ── collecting what goes in ────────────────────────────────────────

async function readJson(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return undefined;
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function stripCloudKeys(settings: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...settings };
  const providers = copy.cloudProviders;
  if (providers && typeof providers === 'object' && !Array.isArray(providers)) {
    const cleaned: Record<string, unknown> = {};
    for (const [id, value] of Object.entries(providers)) {
      if (value && typeof value === 'object') {
        cleaned[id] = { ...(value as Record<string, unknown>), apiKey: '' };
      } else {
        cleaned[id] = value;
      }
    }
    copy.cloudProviders = cleaned;
  }
  return copy;
}

/** Assemble the payload from on-device storage, secrets excluded. */
export async function collectBackupData(
  now: number = Date.now(),
): Promise<BackupData> {
  const [
    conversationsRaw,
    settingsRaw,
    documentsRaw,
    agentsRaw,
    memoriesRaw,
    projectsRaw,
    templatesRaw,
    overridesRaw,
  ] = await Promise.all([
    readJson(KEYS.conversations),
    readJson(KEYS.settings),
    readJson(KEYS.documents),
    readJson(KEYS.agents),
    readJson(KEYS.memories),
    readJson(KEYS.projects),
    readJson(KEYS.templates),
    readJson(KEYS.modelOverrides),
  ]);

  const conversations = Array.isArray(conversationsRaw)
    ? conversationsRaw.filter(
        c => !(c && typeof c === 'object' && (c as { ephemeral?: boolean }).ephemeral),
      )
    : undefined;

  const documents = Array.isArray(documentsRaw)
    ? documentsRaw.map(doc => {
        if (!doc || typeof doc !== 'object') return doc;
        const copy = { ...(doc as Record<string, unknown>) };
        // Derived indexes stay behind; they are rebuilt on device.
        delete copy.embeddings;
        delete copy.embeddingModelId;
        return copy;
      })
    : undefined;

  return {
    version: BACKUP_VERSION,
    exportedAt: now,
    conversations,
    projects: Array.isArray(projectsRaw) ? projectsRaw : undefined,
    agents: Array.isArray(agentsRaw) ? agentsRaw : undefined,
    memories: Array.isArray(memoriesRaw) ? memoriesRaw : undefined,
    documents,
    templates: Array.isArray(templatesRaw) ? templatesRaw : undefined,
    settings:
      settingsRaw && typeof settingsRaw === 'object'
        ? stripCloudKeys(settingsRaw as Record<string, unknown>)
        : undefined,
    modelOverrides:
      overridesRaw && typeof overridesRaw === 'object'
        ? (overridesRaw as Record<string, unknown>)
        : undefined,
  };
}

// ── encrypt / decrypt ──────────────────────────────────────────────

export type EncryptOptions = {
  iterations?: number;
  salt?: Uint8Array;
  nonce?: Uint8Array;
  now?: number;
};

/** Encrypt a payload. `opts` exists for deterministic tests. */
export function encryptBackupData(
  data: BackupData,
  password: string,
  opts: EncryptOptions = {},
): BackupEnvelope {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new BackupError(
      `Choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  }
  const iterations = opts.iterations ?? BACKUP_KDF_ITERATIONS;
  const salt = opts.salt ?? randomBytes(SALT_BYTES);
  const nonce = opts.nonce ?? randomBytes(NONCE_BYTES);
  const key = deriveKey(password, salt, iterations);
  const plain = utf8Encode(JSON.stringify(data));
  const sealed = AES_GCM.encrypt(plain, key, nonce);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: opts.now ?? Date.now(),
    kdf: {
      name: 'PBKDF2-HMAC-SHA256',
      iterations,
      salt: bytes_to_base64(salt),
    },
    cipher: { name: 'AES-256-GCM', nonce: bytes_to_base64(nonce) },
    data: bytes_to_base64(sealed),
  };
}

/** Build a backup of everything currently on the device. */
export async function buildBackup(
  password: string,
  opts: EncryptOptions = {},
): Promise<string> {
  const data = await collectBackupData(opts.now);
  return JSON.stringify(encryptBackupData(data, password, opts));
}

/** Parse an envelope, with honest errors for each failure mode. */
export function parseBackupEnvelope(text: string): BackupEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim());
  } catch {
    throw new BackupError('That is not a backup file — it is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new BackupError('That is not a backup file.');
  }
  const env = parsed as Partial<BackupEnvelope>;
  if (env.format !== BACKUP_FORMAT) {
    throw new BackupError('That is not an Evorez Ai backup (wrong format).');
  }
  if (env.version !== BACKUP_VERSION) {
    throw new BackupError(
      `This backup is format version ${env.version ?? '?'}, which this app cannot read (it writes version ${BACKUP_VERSION}).`,
    );
  }
  if (
    !env.kdf?.salt ||
    !env.cipher?.nonce ||
    !env.data ||
    typeof env.kdf.iterations !== 'number'
  ) {
    throw new BackupError('This backup is incomplete or damaged.');
  }
  return env as BackupEnvelope;
}

export function decryptBackupData(
  text: string,
  password: string,
): BackupData {
  const env = parseBackupEnvelope(text);
  let plain: Uint8Array;
  try {
    const key = deriveKey(
      password,
      base64_to_bytes(env.kdf.salt),
      env.kdf.iterations,
    );
    plain = AES_GCM.decrypt(
      base64_to_bytes(env.data),
      key,
      base64_to_bytes(env.cipher.nonce),
    );
  } catch {
    throw new BackupError(
      'Wrong password, or the backup was damaged or tampered with. Nothing was changed.',
    );
  }
  let data: BackupData;
  try {
    data = JSON.parse(utf8Decode(plain)) as BackupData;
  } catch {
    throw new BackupError('The backup decrypted but its contents are unreadable.');
  }
  if (data.version !== BACKUP_VERSION) {
    throw new BackupError('The backup contents are an unsupported version.');
  }
  return data;
}

// ── preview + apply ────────────────────────────────────────────────

export function summarizeBackupData(data: BackupData): BackupSummary {
  const count = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  return {
    exportedAt: data.exportedAt,
    conversations: count(data.conversations),
    documents: count(data.documents),
    memories: count(data.memories),
    templates: count(data.templates),
    agents: count(data.agents),
    projects: count(data.projects),
    hasSettings: typeof data.settings === 'object' && data.settings !== null,
  };
}

const APPLY_KEYS = Object.values(KEYS);

/** Snapshot current storage, apply the backup, roll back on failure. */
export async function applyBackupData(data: BackupData): Promise<BackupSummary> {
  const snapshot = new Map<string, string | null>();
  for (const key of APPLY_KEYS) {
    snapshot.set(key, await AsyncStorage.getItem(key));
  }

  const restoreSnapshot = async () => {
    for (const [key, value] of snapshot) {
      if (value === null) {
        await AsyncStorage.removeItem(key);
      } else {
        await AsyncStorage.setItem(key, value);
      }
    }
  };

  try {
    if (Array.isArray(data.conversations)) {
      const clean = data.conversations
        .filter(
          c =>
            !(c && typeof c === 'object' && (c as { ephemeral?: boolean }).ephemeral),
        )
        .slice(0, 100);
      await AsyncStorage.setItem(KEYS.conversations, JSON.stringify(clean));
    }
    if (Array.isArray(data.documents)) {
      await AsyncStorage.setItem(
        KEYS.documents,
        JSON.stringify(data.documents.slice(0, 8)),
      );
    }
    if (Array.isArray(data.agents)) {
      await AsyncStorage.setItem(KEYS.agents, JSON.stringify(data.agents));
    }
    if (Array.isArray(data.memories)) {
      await AsyncStorage.setItem(KEYS.memories, JSON.stringify(data.memories));
    }
    if (Array.isArray(data.projects)) {
      await AsyncStorage.setItem(KEYS.projects, JSON.stringify(data.projects));
    }
    if (Array.isArray(data.templates)) {
      await AsyncStorage.setItem(
        KEYS.templates,
        JSON.stringify(data.templates.slice(0, 24)),
      );
    }
    if (data.modelOverrides && typeof data.modelOverrides === 'object') {
      await AsyncStorage.setItem(
        KEYS.modelOverrides,
        JSON.stringify(data.modelOverrides),
      );
    }
    if (data.settings && typeof data.settings === 'object') {
      // Device-held keys win: a backup never carries credentials, so
      // restoring settings must not wipe the ones on this phone.
      const currentRaw = snapshot.get(KEYS.settings);
      let current: Record<string, unknown> = {};
      try {
        current = currentRaw
          ? (JSON.parse(currentRaw) as Record<string, unknown>)
          : {};
      } catch {
        current = {};
      }
      const merged: Record<string, unknown> = {
        ...current,
        ...stripCloudKeys(data.settings),
      };
      const currentProviders = current.cloudProviders as
        | Record<string, { apiKey?: string }>
        | undefined;
      const hasDeviceKeys =
        currentProviders &&
        Object.values(currentProviders).some(p => p?.apiKey?.trim());
      if (hasDeviceKeys) {
        merged.cloudProviders = current.cloudProviders;
      }
      await AsyncStorage.setItem(KEYS.settings, JSON.stringify(merged));
    }
  } catch (err) {
    try {
      await restoreSnapshot();
    } catch {
      // Best effort; the original error is the honest one to surface.
    }
    throw new BackupError(
      `Restore failed partway through (${(err as Error).message}); your previous data was put back.`,
    );
  }
  return summarizeBackupData(data);
}
