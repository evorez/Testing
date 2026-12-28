/**
 * Encrypted backup (V2 section 27 / EV-REQ-043).
 *
 * Round-trip with the real AES-GCM/PBKDF2 primitives (verified
 * against NIST/RFC vectors in the helper test), wrong-password and
 * tamper rejection, secret exclusion (cloud keys, temporary chats,
 * derived embeddings), settings merge that preserves on-device
 * keys, and rollback when a write fails mid-restore.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  applyBackupData,
  buildBackup,
  decryptBackupData,
  encryptBackupData,
  parseBackupEnvelope,
  summarizeBackupData,
  BackupError,
  type BackupData,
} from '../src/llama/backup';
import { AES_GCM, Pbkdf2HmacSha256 } from 'asmcrypto.js';

const store = new Map<string, string>();
const mock = AsyncStorage as unknown as Record<string, jest.Mock>;

const FAST = {
  iterations: 1000,
  salt: new Uint8Array(16).fill(7),
  nonce: new Uint8Array(12).fill(9),
};

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
});

describe('crypto primitives (published vectors)', () => {
  it('PBKDF2-HMAC-SHA256 matches RFC 7914 vectors', () => {
    const enc = new TextEncoder();
    const dk1 = Pbkdf2HmacSha256(enc.encode('password'), enc.encode('salt'), 1, 32);
    expect(Buffer.from(dk1).toString('hex')).toBe(
      '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b',
    );
    const dk4096 = Pbkdf2HmacSha256(
      enc.encode('password'),
      enc.encode('salt'),
      4096,
      32,
    );
    expect(Buffer.from(dk4096).toString('hex')).toBe(
      'c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a',
    );
  });

  it('AES-128-GCM matches NIST test case 2 (ciphertext + tag)', () => {
    const ct = AES_GCM.encrypt(new Uint8Array(16), new Uint8Array(16), new Uint8Array(12));
    expect(Buffer.from(ct).toString('hex')).toBe(
      '0388dace60b6a392f328c2b971b2fe78' + // ciphertext (16 bytes)
      'ab6e47d42cec13bdf53a67b21257bddf', // tag (16 bytes)
    );
    // Test case 1: empty plaintext → tag only.
    const empty = AES_GCM.encrypt(new Uint8Array(0), new Uint8Array(16), new Uint8Array(12));
    expect(Buffer.from(empty).toString('hex')).toBe(
      '58e2fccefa7e3061367f1d57a4e7455a',
    );
  });
});

const sampleData = (): BackupData => ({
  version: 1,
  exportedAt: 123,
  conversations: [
    { id: 'c1', title: 'Hello', createdAt: 1, updatedAt: 2, messages: [] },
  ],
  documents: [{ id: 'd1', name: 'Notes', chunks: [] }],
  memories: [{ id: 'm1', text: 'likes tea' }],
  templates: [{ id: 't1', name: 'Hi', body: 'Dear {{name}}' }],
  settings: { temperature: 0.5 },
});

describe('encrypt / decrypt', () => {
  it('round-trips the payload', () => {
    const data = sampleData();
    const env = encryptBackupData(data, 'correct horse', FAST);
    const text = JSON.stringify(env);
    expect(decryptBackupData(text, 'correct horse')).toEqual(data);
  });

  it('rejects short passwords', () => {
    expect(() => encryptBackupData(sampleData(), 'short', FAST)).toThrow(
      BackupError,
    );
  });

  it('rejects a wrong password and changes nothing', () => {
    const text = JSON.stringify(encryptBackupData(sampleData(), 'right-password', FAST));
    expect(() => decryptBackupData(text, 'wrong-password')).toThrow(
      /Wrong password/,
    );
    expect(store.size).toBe(0);
  });

  it('rejects tampered ciphertext', () => {
    const env = encryptBackupData(sampleData(), 'right-password', FAST);
    const tampered = { ...env, data: env.data.slice(0, -4) + 'AAAA' };
    expect(() =>
      decryptBackupData(JSON.stringify(tampered), 'right-password'),
    ).toThrow(/Wrong password|damaged|tampered/);
  });

  it('gives honest errors for non-backups and future versions', () => {
    expect(() => parseBackupEnvelope('hello')).toThrow(/not valid JSON/);
    expect(() => parseBackupEnvelope('{"format":"other"}')).toThrow(/wrong format/);
    expect(() =>
      parseBackupEnvelope(
        JSON.stringify({
          format: 'evorez-backup',
          version: 99,
          kdf: { salt: 'x', iterations: 1 },
          cipher: { nonce: 'y' },
          data: 'z',
        }),
      ),
    ).toThrow(/version 99/);
  });

  it('summarizes counts for the restore preview', () => {
    const s = summarizeBackupData(sampleData());
    expect(s.conversations).toBe(1);
    expect(s.documents).toBe(1);
    expect(s.memories).toBe(1);
    expect(s.templates).toBe(1);
    expect(s.hasSettings).toBe(true);
  });
});

describe('collect → build → restore against storage', () => {
  function seedStorage() {
    store.set(
      'phoneai.settings.v1',
      JSON.stringify({
        temperature: 0.9,
        cloudProviders: { openrouter: { apiKey: 'sk-secret-marker' } },
      }),
    );
    store.set(
      'phoneai.conversations.v2',
      JSON.stringify([
        { id: 'c_keep', title: 'Keep me', messages: [] },
        { id: 'tmp_1', title: 'Temporary chat', ephemeral: true, messages: [{ content: 'ephemeral-marker' }] },
      ]),
    );
    store.set(
      'phoneai.documents.v1',
      JSON.stringify([
        { id: 'd1', name: 'Doc', chunks: [{ text: 'hello' }], embeddings: [[0.123456]], embeddingModelId: 'm1' },
      ]),
    );
  }

  it('never puts cloud keys, temporary chats, or embeddings in a backup', async () => {
    seedStorage();
    const text = await buildBackup('correct horse', FAST);
    expect(text).not.toContain('sk-secret-marker');
    expect(text).not.toContain('ephemeral-marker');
    const data = decryptBackupData(text, 'correct horse');
    const plain = JSON.stringify(data);
    expect(plain).not.toContain('sk-secret-marker');
    expect(plain).not.toContain('ephemeral-marker');
    expect(plain).not.toContain('0.123456');
    expect(data.conversations).toHaveLength(1);
    expect((data.documents?.[0] as Record<string, unknown>).embeddings).toBeUndefined();
  });

  it('restore preserves on-device cloud keys while applying settings', async () => {
    seedStorage();
    const text = await buildBackup('correct horse', FAST);
    // Simulate a different device state: different settings, own key.
    store.set(
      'phoneai.settings.v1',
      JSON.stringify({
        temperature: 0.1,
        cloudProviders: { openrouter: { apiKey: 'sk-device-key' } },
      }),
    );
    store.set('phoneai.conversations.v2', '[]');
    const data = decryptBackupData(text, 'correct horse');
    await applyBackupData(data);
    const settings = JSON.parse(store.get('phoneai.settings.v1') ?? '{}');
    expect(settings.temperature).toBe(0.9);
    expect(settings.cloudProviders.openrouter.apiKey).toBe('sk-device-key');
    const convs = JSON.parse(store.get('phoneai.conversations.v2') ?? '[]');
    expect(convs).toHaveLength(1);
    expect(convs[0].id).toBe('c_keep');
  });

  it('rolls back every key when a write fails mid-restore', async () => {
    seedStorage();
    const before = new Map(store);
    const data = sampleData();
    let writes = 0;
    const realSet = mock.setItem.getMockImplementation();
    mock.setItem.mockImplementation(async (k: string, v: string) => {
      writes += 1;
      if (writes === 3) throw new Error('disk full (test)');
      store.set(k, v);
    });
    await expect(applyBackupData(data)).rejects.toThrow(/put back/);
    mock.setItem.mockImplementation(realSet);
    for (const [k, v] of before) {
      expect(store.get(k)).toBe(v);
    }
  });
});
