/**
 * The calculator is the one place where a language model can hand us an
 * expression that gets evaluated. It must never be able to reach the JS
 * runtime, so these tests are the safety net for that.
 */

import { runTool, toolDefinitions, TOOLS } from '../src/agent/tools';

const ctx = {
  sandboxRoot: '/data/user/0/in.evorez.ai/files',
  allowNetwork: false,
};

describe('calculator tool', () => {
  it('evaluates basic arithmetic', async () => {
    expect(await runTool('calculator', { expression: '2 + 2' }, ctx)).toBe('4');
    expect(await runTool('calculator', { expression: '10 / 4' }, ctx)).toBe('2.5');
    expect(await runTool('calculator', { expression: '7 % 3' }, ctx)).toBe('1');
  });

  it('respects precedence and parentheses', async () => {
    expect(await runTool('calculator', { expression: '2 + 3 * 4' }, ctx)).toBe('14');
    expect(await runTool('calculator', { expression: '(2 + 3) * 4' }, ctx)).toBe('20');
  });

  it('handles exponents and unary minus', async () => {
    expect(await runTool('calculator', { expression: '2^10' }, ctx)).toBe('1024');
    expect(await runTool('calculator', { expression: '-5 + 3' }, ctx)).toBe('-2');
  });

  it('refuses to execute JavaScript', async () => {
    const out = await runTool(
      'calculator',
      { expression: 'globalThis.process.exit(1)' },
      ctx,
    );
    expect(out.startsWith('Error:')).toBe(true);
  });

  it('refuses function calls and property access', async () => {
    for (const expr of [
      'require("fs")',
      'constructor.constructor("return 1")()',
      'this.constructor',
      'alert(1)',
    ]) {
      const out = await runTool('calculator', { expression: expr }, ctx);
      expect(out.startsWith('Error:')).toBe(true);
    }
  });

  it('reports division by zero instead of returning Infinity', async () => {
    const out = await runTool('calculator', { expression: '1 / 0' }, ctx);
    expect(out).toContain('Division by zero');
  });

  it('reports malformed input', async () => {
    expect(
      (await runTool('calculator', { expression: '2 +' }, ctx)).startsWith('Error:'),
    ).toBe(true);
    expect(
      (await runTool('calculator', { expression: '(1 + 2' }, ctx)).startsWith('Error:'),
    ).toBe(true);
  });
});

describe('tool registry', () => {
  it('hides network tools unless they are allowed', async () => {
    const withoutNet = toolDefinitions(false).map(t => t.function.name);
    const withNet = toolDefinitions(true).map(t => t.function.name);

    expect(withoutNet).not.toContain('web_fetch');
    expect(withNet).toContain('web_fetch');
  });

  it('refuses web_fetch when network tools are disabled', async () => {
    const out = await runTool('web_fetch', { url: 'https://example.com' }, ctx);
    expect(out).toContain('network tools are disabled');
  });

  it('searches only knowledge explicitly supplied for the current agent', async () => {
    const out = await runTool(
      'knowledge_search',
      { query: 'Kashmir' },
      {
        ...ctx,
        knowledge: [
          { text: 'Kashmir notes for agent A', source: 'A.txt' },
        ],
      },
    );
    // The tool receives an already scoped list; it has no library fallback.
    expect(out).toContain('A.txt');
    expect(
      await runTool('knowledge_search', { query: 'Other private' }, {
        ...ctx,
        knowledge: [{ text: 'Kashmir notes for agent A', source: 'A.txt' }],
      }),
    ).toContain('No matching local knowledge passages');
  });

  it('rejects unknown tools', async () => {
    const out = await runTool('rm_rf', { path: '/' }, ctx);
    expect(out).toContain('unknown tool');
  });

  it('confines file reads to the sandbox', async () => {
    const out = await runTool(
      'read_text_file',
      { path: '../../../../etc/passwd' },
      ctx,
    );
    expect(out).toContain('escapes the workspace');
  });

  it('exposes every tool with a valid schema', () => {
    TOOLS.forEach(tool => {
      expect(tool.name).toMatch(/^[a-z_]+$/);
      expect(tool.description.length).toBeGreaterThan(10);
      expect(tool.parameters.type).toBe('object');
    });
  });
});
