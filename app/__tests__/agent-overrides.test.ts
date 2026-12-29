import { BUILTIN_AGENTS, updateAgent } from '../src/store/agents';
import { memoriesForTurn, type MemoryEntry } from '../src/store/memory';
import { themeForPreset } from '../src/theme';

describe('assistant overrides', () => {
  it('clears optional model and voice values when the editor is blank', () => {
    const source = BUILTIN_AGENTS[0];
    const configured = updateAgent([source], source.id, {
      modelId: 'catalog-model',
      voiceLocale: 'en-IN',
      voiceId: 'voice-1',
    })[0];
    expect(configured.modelId).toBe('catalog-model');

    const cleared = updateAgent([configured], source.id, {
      modelId: '',
      voiceLocale: '',
      voiceId: '',
    })[0];
    expect(cleared.modelId).toBeUndefined();
    expect(cleared.voiceLocale).toBeUndefined();
    expect(cleared.voiceId).toBeUndefined();
  });

  it('can restrict an assistant to memories scoped to that assistant', () => {
    const entries: MemoryEntry[] = [
      { id: 'global', text: 'Global fact', scope: 'global', createdAt: 1 },
      { id: 'project', text: 'Project fact', scope: 'project', scopeId: 'p1', createdAt: 2 },
      { id: 'agent', text: 'Agent fact', scope: 'agent', scopeId: 'a1', createdAt: 3 },
      { id: 'other', text: 'Other agent', scope: 'agent', scopeId: 'a2', createdAt: 4 },
    ];
    expect(
      memoriesForTurn(entries, { projectId: 'p1', agentId: 'a1', agentOnly: true }).included.map(
        entry => entry.id,
      ),
    ).toEqual(['agent']);
  });
});

describe('appearance presets', () => {
  it('forces opaque chrome for the low-performance Aurora fallback', () => {
    const theme = themeForPreset('aurora', 'dark', 'glass', true);
    expect(theme.preset).toBe('aurora');
    expect(theme.glass).toBe(false);
    expect(theme.material).toBe('solid');
    expect(theme.lowPerformance).toBe(true);
  });
});
