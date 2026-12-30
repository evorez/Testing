import {
  BACKUP_FORMAT,
  createBackup,
  parseBackup,
  serializeBackup,
} from '../src/store/backup';
import { DEFAULT_PERSISTED } from '../src/store/settings';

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
});
