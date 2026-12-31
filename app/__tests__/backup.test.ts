let mockSecureStorageAvailable = true;

jest.mock('../src/store/secureStorage', () => {
  const NodeBuffer = jest.requireActual('buffer').Buffer;
  const crypto = jest.requireActual('crypto');
  const key = crypto.randomBytes(32);
  const ivBytes = 12;
  const tagBytes = 16;
  return {
    get isSecureStorageAvailable() {
      return mockSecureStorageAvailable;
    },
    encryptSecret: jest.fn(async (value: string) => {
      const iv = crypto.randomBytes(ivBytes);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const encrypted = NodeBuffer.concat([
        cipher.update(value, 'utf8'),
        cipher.final(),
      ]);
      // Match the native bridge's IV + ciphertext + GCM tag layout.
      return NodeBuffer.concat([
        iv,
        encrypted,
        cipher.getAuthTag(),
      ]).toString('base64');
    }),
    decryptSecret: jest.fn(async (value: string) => {
      try {
        const bytes = NodeBuffer.from(value, 'base64');
        if (bytes.length <= ivBytes + tagBytes) return null;
        const iv = bytes.subarray(0, ivBytes);
        const tag = bytes.subarray(bytes.length - tagBytes);
        const encrypted = bytes.subarray(ivBytes, bytes.length - tagBytes);
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        return NodeBuffer.concat([
          decipher.update(encrypted),
          decipher.final(),
        ]).toString('utf8');
      } catch {
        return null;
      }
    }),
  };
});

import * as RNFS from '@dr.pogodin/react-native-fs';
import {
  BACKUP_ENVELOPE_FORMAT,
  BACKUP_FORMAT,
  createBackup,
  parseBackup,
  parseBackupFile,
  serializeBackup,
  writeBackup,
} from '../src/store/backup';
import {
  decryptSecret,
  encryptSecret,
} from '../src/store/secureStorage';
import { DEFAULT_PERSISTED } from '../src/store/settings';

beforeEach(() => {
  mockSecureStorageAvailable = true;
  jest.clearAllMocks();
});

function source() {
  return {
    settings: {
      ...DEFAULT_PERSISTED,
      accentColor: 'blue' as const,
      fontScale: 'large' as const,
      cloudProviders: {
        openrouter: {
          apiKey: 'provider-secret',
          apiKeyEncrypted: 'provider-ciphertext',
        },
      },
    },
    conversations: [
      {
        id: 'c_1',
        title: 'A private chat',
        createdAt: 1,
        updatedAt: 2,
        messages: [
          {
            id: 'm_1',
            role: 'user' as const,
            content: 'Remember this chat',
            createdAt: 2,
          },
        ],
      },
    ],
    projects: [{ id: 'p_1', name: 'Project', createdAt: 1 }],
    agents: [
      {
        id: 'agent_1',
        name: 'Researcher',
        description: 'Local research helper',
        personality: 'Careful',
        instructions: 'Cite sources',
        temperature: null,
        builtin: false,
      },
    ],
    memories: [
      {
        id: 'mem_1',
        text: 'Likes concise answers',
        scope: 'global' as const,
        createdAt: 1,
      },
    ],
    documents: [
      {
        id: 'doc_1',
        name: 'Notes.txt',
        createdAt: 1,
        textLength: 5,
        chunks: [{ index: 0, text: 'Notes', startChar: 0, endChar: 5 }],
      },
    ],
  };
}

describe('local backup format', () => {
  it('round-trips local data while excluding provider credentials', () => {
    const backup = createBackup(source());
    const raw = serializeBackup(backup);

    expect(raw).not.toContain('provider-secret');
    expect(raw).not.toContain('provider-ciphertext');
    expect(raw).not.toContain('cloudProviders');
    expect(raw).not.toContain('apiKey');

    const restored = parseBackup(raw);
    expect(restored.format).toBe(BACKUP_FORMAT);
    expect(restored.settings.accentColor).toBe('blue');
    expect(restored.settings.fontScale).toBe('large');
    expect(restored.conversations).toHaveLength(1);
    expect(restored.agents).toHaveLength(1);
    expect(restored.memories).toHaveLength(1);
    expect(restored.documents).toHaveLength(1);
  });

  it('rejects a crafted credential field instead of importing it', () => {
    const value = JSON.parse(serializeBackup(createBackup(source())));
    value.settings.cloudProviders = {
      openrouter: { apiKey: 'attacker-controlled-secret' },
    };

    expect(() => parseBackup(JSON.stringify(value))).toThrow(
      /non-backup settings field/,
    );
  });

  it('rejects credential fields nested in agent or message objects', () => {
    const value = JSON.parse(serializeBackup(createBackup(source())));
    value.agents[0].apiKey = 'nested-secret';
    expect(() => parseBackup(JSON.stringify(value))).toThrow(
      /credential field/,
    );

    const nestedSource = source();
    (nestedSource.agents[0] as any).apiKey = 'nested-secret';
    expect(() => createBackup(nestedSource)).toThrow(/credential field/);
  });

  it.each([
    'apiKey',
    'api_key',
    'api.key',
    'API-KEY',
    'authorization',
    'accessToken',
    'refreshToken',
    'clientSecret',
    'privateKey',
    'password',
    'token',
  ])('rejects nested credential field %s in tool arguments', field => {
    const value = JSON.parse(serializeBackup(createBackup(source())));
    value.conversations[0].messages[0].toolCalls = [
      { id: 'call_1', name: 'fetch', args: { [field]: 'nested-secret' } },
    ];

    expect(() => parseBackup(JSON.stringify(value))).toThrow(
      /credential field/,
    );
  });

  it('rejects malformed JSON and unsupported versions', () => {
    expect(() => parseBackup('{not json')).toThrow(/valid JSON/);
    const value = JSON.parse(serializeBackup(createBackup(source())));
    value.version = 99;
    expect(() => parseBackup(JSON.stringify(value))).toThrow(
      /not supported/,
    );
  });

  it('rejects an invalid conversation without returning a partial backup', () => {
    const value = JSON.parse(serializeBackup(createBackup(source())));
    value.conversations = [{ id: 'missing-messages' }];
    expect(() => parseBackup(JSON.stringify(value))).toThrow(
      /invalid conversation/,
    );
  });

  it('encrypts the complete private payload before writing the file', async () => {
    const backup = createBackup(source());
    await writeBackup(backup);

    const write = (RNFS.writeFile as jest.Mock).mock.calls.at(-1);
    expect(write).toBeTruthy();
    const raw = write[1] as string;
    expect(raw).not.toContain('Remember this chat');
    expect(raw).not.toContain('Likes concise answers');
    expect(raw).not.toContain('Notes');
    expect(raw).not.toContain('provider-secret');

    const envelope = JSON.parse(raw);
    expect(envelope.format).toBe(BACKUP_ENVELOPE_FORMAT);
    expect(typeof envelope.payload).toBe('string');
    const decryptedPayload = await decryptSecret(envelope.payload);
    expect(decryptedPayload).not.toContain('provider-secret');
    expect(decryptedPayload).not.toContain('provider-ciphertext');
    expect(decryptedPayload).not.toContain('cloudProviders');
    const restored = await parseBackupFile(raw);
    expect(restored.conversations[0].messages[0].content).toBe(
      'Remember this chat',
    );
    expect(restored.memories[0].text).toBe('Likes concise answers');
    expect(restored.documents[0].chunks[0].text).toBe('Notes');
  });

  it('rejects plaintext imports instead of exporting private text', async () => {
    await expect(
      parseBackupFile(serializeBackup(createBackup(source()))),
    ).rejects.toThrow(/Unencrypted backups are not accepted/);
  });

  it('rejects modified ciphertext when GCM authentication fails', async () => {
    await writeBackup(createBackup(source()));
    const raw = (RNFS.writeFile as jest.Mock).mock.calls.at(-1)![1] as string;
    const envelope = JSON.parse(raw);
    const bytes = Buffer.from(envelope.payload, 'base64');
    bytes[bytes.length - 1] = (bytes[bytes.length - 1] + 1) % 256;
    envelope.payload = bytes.toString('base64');

    await expect(parseBackupFile(JSON.stringify(envelope))).rejects.toThrow(
      /could not be decrypted/,
    );
  });

  it('fails closed when Android Keystore is unavailable', async () => {
    // Create a valid envelope while security is available, then simulate a
    // device without the native Keystore bridge.
    await writeBackup(createBackup(source()));
    const envelope = JSON.parse(
      (RNFS.writeFile as jest.Mock).mock.calls.at(-1)![1] as string,
    );
    mockSecureStorageAvailable = false;

    await expect(parseBackupFile(JSON.stringify(envelope))).rejects.toThrow(
      /Keystore security, which is not available/,
    );
    const writes = (RNFS.writeFile as jest.Mock).mock.calls.length;
    await expect(writeBackup(createBackup(source()))).rejects.toThrow(
      /No unencrypted backup was written/,
    );
    expect((RNFS.writeFile as jest.Mock).mock.calls).toHaveLength(writes);
  });

  it('keeps parser validation fail-closed for malformed and unknown files', async () => {
    await expect(parseBackupFile('{not json')).rejects.toThrow(/valid JSON/);
    await expect(parseBackupFile('{"format":"unknown"}')).rejects.toThrow(
      /not supported/,
    );

    await writeBackup(createBackup(source()));
    const envelope = JSON.parse(
      (RNFS.writeFile as jest.Mock).mock.calls.at(-1)![1] as string,
    );
    envelope.version = 99;
    await expect(parseBackupFile(JSON.stringify(envelope))).rejects.toThrow(
      /not supported/,
    );
  });

  it('writes nothing when encryption fails', async () => {
    (encryptSecret as jest.Mock).mockResolvedValueOnce(null);
    const writes = (RNFS.writeFile as jest.Mock).mock.calls.length;
    await expect(writeBackup(createBackup(source()))).rejects.toThrow(
      /could not be encrypted/,
    );
    expect((RNFS.writeFile as jest.Mock).mock.calls).toHaveLength(writes);
  });
});
