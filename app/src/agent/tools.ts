/**
 * Tool registry for the on-device agent.
 *
 * These are the "hands" of your AI. The model never executes anything itself —
 * it emits a JSON tool call, this module decides whether to run it, runs it in
 * a sandboxed way, and hands the result back to the model.
 *
 * Safety model:
 *   - Every tool is opt-in. Network tools stay off until the user enables them.
 *   - File access is confined to the app's own documents directory.
 *   - The calculator uses a real parser, never `eval`.
 */

export type ToolContext = {
  /** Root directory for file access (app documents dir). */
  sandboxRoot: string;
  /** Allow tools that hit the network. */
  allowNetwork: boolean;
  /** Explicit per-turn approval for a new private file write. */
  allowFileWrite?: boolean;
  /** Explicit approval for external/destructive/cost actions. */
  allowExternalActions?: boolean;
  allowCostActions?: boolean;
  /** Local knowledge passages, never a credential or unrestricted file root. */
  knowledge?: Array<{ text: string; source?: string }>;
};

export type ToolSpec = {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
  /** Runs the tool. Must never throw — return an error string instead. */
  run: (args: Record<string, any>, ctx: ToolContext) => Promise<string>;
  /** Approval required before this tool can execute. */
  approval?: 'file-write' | 'external' | 'destructive' | 'cost';
  /** Safe to retry a failed read/GET; never true for side effects. */
  idempotent?: boolean;
};

// ───────────────────────────── Calculator ─────────────────────────────

/**
 * Minimal recursive-descent expression evaluator.
 * Supports + - * / % ^, parentheses, unary minus, and common functions.
 * Deliberately NOT eval(): the expression comes from a language model and
 * must never be able to touch the JS runtime.
 */
function evaluateExpression(input: string): number {
  const src = input.replace(/\s+/g, '');
  let pos = 0;

  const eat = (ch: string) => {
    if (src[pos] === ch) {
      pos += 1;
      return true;
    }
    return false;
  };

  function parseExpression(): number {
    let left = parseTerm();
    for (;;) {
      if (eat('+')) left += parseTerm();
      else if (eat('-')) left -= parseTerm();
      else return left;
    }
  }

  function parseTerm(): number {
    let left = parseUnary();
    for (;;) {
      if (eat('*')) left *= parseUnary();
      else if (eat('/')) {
        const d = parseUnary();
        if (d === 0) throw new Error('Division by zero');
        left /= d;
      } else if (eat('%')) {
        const d = parseUnary();
        if (d === 0) throw new Error('Modulo by zero');
        left %= d;
      } else return left;
    }
  }

  function parseUnary(): number {
    if (eat('-')) return -parseUnary();
    if (eat('+')) return parseUnary();
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePrimary();
    if (eat('^')) return Math.pow(base, parseUnary());
    return base;
  }

  function parsePrimary(): number {
    if (eat('(')) {
      const v = parseExpression();
      if (!eat(')')) throw new Error('Missing closing parenthesis');
      return v;
    }
    const start = pos;
    while (pos < src.length && /[0-9._]/.test(src[pos])) pos += 1;
    if (start === pos) throw new Error(`Unexpected token at position ${pos}`);
    const raw = src.slice(start, pos).replace(/_/g, '');
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error(`Invalid number "${raw}"`);
    return value;
  }

  const result = parseExpression();
  if (pos !== src.length) {
    throw new Error(`Unexpected trailing input at position ${pos}`);
  }
  return result;
}

// ───────────────────────────── Tool definitions ─────────────────────────────

const calculator: ToolSpec = {
  name: 'calculator',
  description:
    'Evaluate a mathematical expression and return the numeric result. ' +
    'Supports + - * / % ^ and parentheses.',
  parameters: {
    type: 'object',
    properties: {
      expression: {
        type: 'string',
        description: 'The expression to evaluate, e.g. "(19 * 4) + 23^2"',
      },
    },
    required: ['expression'],
  },
  idempotent: true,
  run: async args => {
    const expression = String(args.expression ?? '');
    if (!expression.trim()) return 'Error: no expression provided.';
    try {
      const value = evaluateExpression(expression);
      return String(Number(value.toFixed(10)));
    } catch (err) {
      return `Error: ${(err as Error).message}`;
    }
  },
};

const currentDateTime: ToolSpec = {
  name: 'current_datetime',
  description:
    'Get the current date and time on the device, optionally in a named IANA timezone.',
  parameters: {
    type: 'object',
    properties: {
      timezone: {
        type: 'string',
        description: 'Optional IANA timezone, e.g. "Asia/Kolkata"',
      },
    },
  },
  idempotent: true,
  run: async args => {
    try {
      const timezone = args.timezone ? String(args.timezone) : undefined;
      const now = new Date();
      const formatted = new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'full',
        timeStyle: 'medium',
        ...(timezone ? { timeZone: timezone } : {}),
      }).format(now);
      return `${formatted}${timezone ? ` (${timezone})` : ' (device local time)'}`;
    } catch (err) {
      return `Error: ${(err as Error).message}`;
    }
  },
};

/**
 * Resolve a model-supplied relative path against a sandbox root.
 *
 * Returns null when the path escapes the root. This has to normalise
 * `..` segments *before* comparing — a naive `startsWith(root)` check is
 * trivially bypassed by "../../etc/passwd", because the joined string still
 * starts with the root.
 */
export function resolveWithinRoot(
  root: string,
  relative: string,
): string | null {
  const normalizedRoot = root.replace(/\/+$/, '');
  const segments: string[] = [];

  for (const segment of String(relative ?? '').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (segments.length === 0) {
        return null; // would climb above the sandbox root
      }
      segments.pop();
      continue;
    }
    segments.push(segment);
  }

  return segments.length
    ? `${normalizedRoot}/${segments.join('/')}`
    : normalizedRoot;
}

const readTextFile: ToolSpec = {
  name: 'read_text_file',
  description:
    'Read a UTF-8 text file from the app workspace (for example a note you saved). ' +
    'Only files inside the workspace are accessible.',
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Path relative to the workspace root, e.g. "notes/idea.txt"',
      },
    },
    required: ['path'],
  },
  idempotent: true,
  run: async (args, ctx) => {
    const relative = String(args.path ?? '').replace(/^\/+/, '');
    const full = resolveWithinRoot(ctx.sandboxRoot, relative);

    if (!full) {
      return 'Error: path escapes the workspace.';
    }

    // Imported lazily so the module stays usable in a test environment.
    const fs = require('../llama/fs');

    if (!(await fs.exists(full))) {
      return `Error: file not found: ${relative}`;
    }
    try {
      const content = await fs.readFile(full, 'utf8');
      const limit = 8000;
      const clipped =
        content.length > limit
          ? `${content.slice(0, limit)}\n… [truncated, ${content.length} chars total]`
          : content;
      return clipped || '(empty file)';
    } catch (err) {
      return `Error: ${(err as Error).message}`;
    }
  },
};

const webFetch: ToolSpec = {
  name: 'web_fetch',
  description:
    'Fetch a web page over HTTP and return its readable text content. ' +
    'Requires the user to have enabled network tools.',
  parameters: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'The full URL, including https://' },
    },
    required: ['url'],
  },
  approval: 'external',
  idempotent: true,
  run: async (args, ctx) => {
    if (!ctx.allowNetwork) {
      return 'Error: network tools are disabled. Ask the user to enable them in Settings.';
    }
    const url = String(args.url ?? '');
    if (!/^https?:\/\//i.test(url)) {
      return 'Error: only http(s) URLs are supported.';
    }
    if (isPrivateHost(url)) {
      return 'Error: private or local addresses are not fetched. Use a public URL.';
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        return `Error: HTTP ${res.status} ${res.statusText}`;
      }
      const type = res.headers.get('content-type') ?? '';
      if (!type.includes('html') && !type.includes('text') && !type.includes('json')) {
        return `Error: unsupported content type "${type}".`;
      }
      const raw = await res.text();
      const text = type.includes('html')
        ? raw
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/\s+/g, ' ')
            .trim()
        : raw;
      const limit = 12000;
      return text.length > limit
        ? `${text.slice(0, limit)}\n… [truncated]`
        : text;
    } catch (err) {
      return `Error: ${(err as Error).message}`;
    }
  },
};

/**
 * Private/loopback hosts are never fetched (V2 section 14):
 * research reads the public web, not the user's router or LAN.
 * This is a hostname-level guard — DNS rebinding to a private
 * address is still possible in principle and is not claimed
 * solved here.
 */
export function isPrivateHost(rawUrl: string): boolean {
  let host: string;
  try {
    host = new URL(rawUrl).hostname.toLowerCase().replace(/^\[(.*)\]$/, '$1');
  } catch {
    return true;
  }
  if (host === 'localhost' || host.endsWith('.local')) {
    return true;
  }
  // IPv6 literals only — an ordinary DNS name may start with 'fc'.
  if (
    host.includes(':') &&
    (host === '::1' ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('fc') ||
      host.startsWith('fd'))
  ) {
    return true;
  }
  const parts = host.split('.');
  if (parts.length === 4 && parts.every(p => /^\d+$/.test(p))) {
    const [a, b] = parts.map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 169 && b === 254) return true;
  }
  return false;
}

const convertUnits: ToolSpec = {
  name: 'convert_units',
  description: 'Convert a numeric temperature, distance or mass between explicitly named units.',
  parameters: {
    type: 'object',
    properties: {
      value: { type: 'number' },
      from: { type: 'string' },
      to: { type: 'string' },
    },
    required: ['value', 'from', 'to'],
  },
  idempotent: true,
  run: async args => {
    const value = Number(args.value);
    const from = String(args.from ?? '').toLowerCase();
    const to = String(args.to ?? '').toLowerCase();
    if (!Number.isFinite(value)) return 'Error: value must be a finite number.';
    const convert = (input: number): number | null => {
      if (from === to) return input;
      if (from === 'celsius' && to === 'fahrenheit') return input * 9 / 5 + 32;
      if (from === 'fahrenheit' && to === 'celsius') return (input - 32) * 5 / 9;
      if (from === 'km' && to === 'miles') return input * 0.621371;
      if (from === 'miles' && to === 'km') return input * 1.609344;
      if (from === 'kg' && to === 'pounds') return input * 2.2046226218;
      if (from === 'pounds' && to === 'kg') return input / 2.2046226218;
      return null;
    };
    const result = convert(value);
    return result === null
      ? `Error: unsupported conversion from ${from || 'unknown'} to ${to || 'unknown'}.`
      : String(Number(result.toFixed(6)));
  },
};

const jsonFormat: ToolSpec = {
  name: 'json_format',
  description: 'Validate and pretty-print a JSON text value without executing it.',
  parameters: {
    type: 'object',
    properties: { text: { type: 'string' } },
    required: ['text'],
  },
  idempotent: true,
  run: async args => {
    try {
      const parsed = JSON.parse(String(args.text ?? ''));
      const formatted = JSON.stringify(parsed, null, 2);
      return formatted.length > 12000 ? `${formatted.slice(0, 12000)}\n… [truncated]` : formatted;
    } catch (err) {
      return `Error: invalid JSON: ${(err as Error).message}`;
    }
  },
};

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      fields.push(current);
      current = '';
    } else current += char;
  }
  fields.push(current);
  return fields;
}

const csvStats: ToolSpec = {
  name: 'csv_stats',
  description: 'Summarize a small CSV text safely: rows, columns and numeric column averages.',
  parameters: {
    type: 'object',
    properties: { text: { type: 'string' } },
    required: ['text'],
  },
  idempotent: true,
  run: async args => {
    const text = String(args.text ?? '');
    if (!text.trim()) return 'Error: no CSV text provided.';
    if (text.length > 100000) return 'Error: CSV input is too large for this tool.';
    const lines = text.split(/\r?\n/).filter(line => line.trim());
    if (!lines.length) return 'Error: no CSV rows found.';
    const rows = lines.map(parseCsvLine);
    const width = rows[0].length;
    if (rows.some(row => row.length !== width)) return 'Error: CSV rows have different column counts.';
    const averages = rows[0].map((header, index) => {
      const values = rows.slice(1).map(row => Number(row[index])).filter(Number.isFinite);
      return values.length ? `${header}: ${Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(4))}` : null;
    }).filter(Boolean);
    return `Rows: ${Math.max(0, rows.length - 1)}; columns: ${width}${averages.length ? `; averages — ${averages.join('; ')}` : ''}`;
  },
};

const knowledgeSearch: ToolSpec = {
  name: 'knowledge_search',
  description: 'Search only the local knowledge passages explicitly provided to this turn.',
  parameters: {
    type: 'object',
    properties: { query: { type: 'string' } },
    required: ['query'],
  },
  idempotent: true,
  run: async (args, ctx) => {
    const query = String(args.query ?? '').trim().toLowerCase();
    if (!query) return 'Error: no search query provided.';
    const matches = (ctx.knowledge ?? []).filter(item => item.text.toLowerCase().includes(query)).slice(0, 5);
    if (!matches.length) return 'No matching local knowledge passages.';
    return matches.map(item => `${item.source ?? 'Local knowledge'}: ${item.text}`).join('\n');
  },
};

const writeTextFile: ToolSpec = {
  name: 'write_text_file',
  description: 'Write a small UTF-8 note inside the app workspace after explicit file-write approval.',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string' },
      content: { type: 'string' },
      overwrite: { type: 'boolean' },
    },
    required: ['path', 'content'],
  },
  approval: 'file-write',
  run: async (args, ctx) => {
    if (!ctx.allowFileWrite) return 'Error: explicit file-write approval is required.';
    const relative = String(args.path ?? '').replace(/^\/+/, '');
    const full = resolveWithinRoot(ctx.sandboxRoot, relative);
    if (!full) return 'Error: path escapes the workspace.';
    const content = String(args.content ?? '');
    if (content.length > 8000) return 'Error: file content is limited to 8000 characters.';
    const fs = require('../llama/fs');
    if ((await fs.exists(full)) && args.overwrite !== true) {
      return 'Error: file already exists; explicit overwrite approval is required.';
    }
    try {
      await fs.writeFile(full, content, 'utf8');
      return `Wrote ${relative}`;
    } catch (err) {
      return `Error: ${(err as Error).message}`;
    }
  },
};

export const TOOLS: ToolSpec[] = [
  calculator,
  currentDateTime,
  readTextFile,
  webFetch,
  convertUnits,
  jsonFormat,
  csvStats,
  knowledgeSearch,
  writeTextFile,
];

export function toolDefinitions(
  allowNetwork: boolean,
  _ctx?: ToolContext,
): any[] {
  return TOOLS.filter(t => {
    if (!allowNetwork && t.name === 'web_fetch') return false;
    // Approval-gated tools remain visible so the runner can ask before
    // executing them. Visibility is not permission: runTool still fails
    // closed without the appropriate standing or per-call approval.
    return true;
  }).map(t => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
}

export async function runTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<string> {
  const tool = TOOLS.find(t => t.name === name);
  if (!tool) {
    return `Error: unknown tool "${name}".`;
  }
  if (tool.name === 'web_fetch' && !ctx.allowNetwork) {
    return 'Error: network tools are disabled.';
  }
  if (tool.approval === 'file-write' && !ctx.allowFileWrite) {
    return 'Error: explicit file-write approval is required.';
  }
  if (
    tool.approval === 'external' &&
    tool.name !== 'web_fetch' &&
    !ctx.allowExternalActions
  ) {
    return 'Error: explicit external-action approval is required.';
  }
  if (tool.approval === 'cost' && !ctx.allowCostActions) {
    return 'Error: explicit cost approval is required.';
  }
  try {
    return await tool.run(args, ctx);
  } catch (err) {
    return `Error: ${(err as Error).message}`;
  }
}

/** Only reads and pure computations may be retried automatically. */
export function toolSupportsRetry(name: string): boolean {
  const tool = TOOLS.find(candidate => candidate.name === name);
  // Idempotence alone is not enough: a network read is still an external
  // action and must not be replayed automatically after a crash.
  return tool?.idempotent === true && tool.approval === undefined;
}

export function toolApproval(name: string): ToolSpec['approval'] {
  return TOOLS.find(tool => tool.name === name)?.approval;
}

export function toolRequiresApproval(name: string): boolean {
  return toolApproval(name) !== undefined;
}
