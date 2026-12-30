import {
  BUILTIN_AGENTS,
  type AgentPreset,
} from '../src/store/agents';
import {
  approveAgentImport,
  parseAgentImport,
  serializeAgent,
  AGENT_PORTABLE_FORMAT,
  AGENT_PORTABLE_VERSION,
} from '../src/store/agentPortable';
import {
  exportAgent,
  importAgentFile,
  shareAgent,
} from '../src/store/agentPortableIO';

const RNFS = require('@dr.pogodin/react-native-fs');
const picker = require('@react-native-documents/picker');
const { Share } = require('react-native');

const agent: AgentPreset = {
  ...BUILTIN_AGENTS[0],
  id: 'agent-custom',
  name: '  Test   Agent ',
  builtin: false,
  avatar: 'shield',
  allowNetworkTools: true,
  memoryEnabled: true,
  isolateMemory: false,
};

beforeAll(() => {
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
});

beforeEach(() => {
  jest.clearAllMocks();
  RNFS.mkdir.mockResolvedValue(undefined);
  RNFS.writeFile.mockResolvedValue(undefined);
  RNFS.unlink.mockResolvedValue(undefined);
  RNFS.readFile.mockResolvedValue('{}');
});

describe('portable agent definitions', () => {
  it('round trips only the supported fields', () => {
    const serialized = serializeAgent(agent);
    const parsed = parseAgentImport(serialized);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.draft).toMatchObject({
      name: 'Test Agent',
      avatar: 'shield',
      allowNetworkTools: true,
      memoryEnabled: true,
    });
    expect(JSON.parse(serialized)).toMatchObject({
      format: AGENT_PORTABLE_FORMAT,
      version: AGENT_PORTABLE_VERSION,
    });
    expect(JSON.parse(serialized).agent).not.toHaveProperty('id');
    expect(JSON.parse(serialized).agent).not.toHaveProperty('builtin');
  });

  it('refuses unknown credential fields instead of importing them', () => {
    const result = parseAgentImport({
      format: AGENT_PORTABLE_FORMAT,
      version: AGENT_PORTABLE_VERSION,
      agent: {
        name: 'Bad',
        description: '',
        personality: '',
        instructions: '',
        temperature: null,
        apiKey: 'sk-test-secret',
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('unsupported fields');
  });

  it('refuses secret-like text in an otherwise valid definition', () => {
    const parsed = parseAgentImport(serializeAgent(agent));
    expect(parsed.ok).toBe(true);
    const envelope = JSON.parse(serializeAgent(agent));
    envelope.agent.instructions = 'password=do-not-share';
    expect(parseAgentImport(envelope).ok).toBe(false);
  });

  it('requires explicit review and never elevates requested permissions', () => {
    const parsed = parseAgentImport(serializeAgent(agent));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(
      approveAgentImport(
        parsed.draft,
        { confirmed: false, allowNetworkTools: true, allowMemory: true },
        'agent-new',
      ),
    ).toBeNull();
    const approved = approveAgentImport(
      parsed.draft,
      { confirmed: true, allowNetworkTools: false, allowMemory: true },
      'agent-new',
    );
    expect(approved).toMatchObject({
      id: 'agent-new',
      builtin: false,
      allowNetworkTools: false,
      memoryEnabled: true,
      isolateMemory: true,
    });
    const noRequest = approveAgentImport(
      { ...parsed.draft, allowNetworkTools: undefined, memoryEnabled: undefined },
      { confirmed: true, allowNetworkTools: true, allowMemory: true },
      'agent-new-2',
    );
    expect(noRequest?.allowNetworkTools).toBe(false);
    expect(noRequest?.memoryEnabled).toBe(false);
  });

  it('revalidates a review draft and refuses malformed confirmation', () => {
    const parsed = parseAgentImport(serializeAgent(agent));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const tampered = {
      ...parsed.draft,
      apiKey: 'sk-test-secret',
    } as typeof parsed.draft;
    expect(
      approveAgentImport(
        tampered,
        { confirmed: true, allowNetworkTools: true, allowMemory: true },
        'agent-tampered',
      ),
    ).toBeNull();
    expect(
      approveAgentImport(
        parsed.draft,
        {
          confirmed: 'yes',
          allowNetworkTools: true,
          allowMemory: true,
        } as unknown as { confirmed: boolean; allowNetworkTools: boolean; allowMemory: boolean },
        'agent-confirmed',
      ),
    ).toBeNull();
  });

  it('refuses malformed permission values during export', () => {
    expect(() =>
      serializeAgent({
        ...agent,
        allowNetworkTools: 'yes',
      } as unknown as AgentPreset),
    ).toThrow('permission');
  });

  it('rejects malformed required fields and keeps export ids inside the exports folder', async () => {
    expect(() =>
      serializeAgent({
        ...agent,
        description: undefined,
      } as unknown as AgentPreset),
    ).toThrow('cannot be shared safely');

    const path = await exportAgent({
      ...agent,
      id: '../../outside',
      name: 'Safe name',
    });
    expect(path).not.toContain('..');
    expect(path).toContain('/exports/evorez-agent-safe-name-');
  });

  it('exports and shares the same secret-free payload', async () => {
    const path = await exportAgent(agent);
    expect(path).toContain('/exports/evorez-agent-test-agent-');
    expect(RNFS.writeFile).toHaveBeenCalledTimes(1);
    const exported = RNFS.writeFile.mock.calls[0][1];
    await shareAgent(agent);
    expect(Share.share).toHaveBeenCalledWith(
      expect.objectContaining({ message: exported }),
    );
  });

  it('removes a picked temporary file after parsing', async () => {
    picker.pick.mockResolvedValue([
      { uri: 'content://agent', name: 'agent.json' },
    ]);
    picker.keepLocalCopy.mockResolvedValue([
      { status: 'success', localUri: '/tmp/agent-copy.json' },
    ]);
    RNFS.readFile.mockResolvedValue(serializeAgent(agent));
    const result = await importAgentFile();
    expect(result.ok).toBe(true);
    expect(picker.keepLocalCopy).toHaveBeenCalledWith(
      expect.objectContaining({ destination: 'cachesDirectory' }),
    );
    expect(RNFS.unlink).toHaveBeenCalledWith('/tmp/agent-copy.json');
  });

  it('cleans up even when the imported definition is invalid', async () => {
    picker.pick.mockResolvedValue([
      { uri: 'content://agent', name: 'agent.json' },
    ]);
    picker.keepLocalCopy.mockResolvedValue([
      { status: 'success', localUri: '/tmp/agent-copy.json' },
    ]);
    RNFS.readFile.mockResolvedValue('not json');
    const result = await importAgentFile();
    expect(result.ok).toBe(false);
    expect(RNFS.unlink).toHaveBeenCalledWith('/tmp/agent-copy.json');
  });
});
