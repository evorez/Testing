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

/**
 * Image generation (V2 section 20 / EV-REQ-036.10): capability-
 * gated and cost-previewed by design. This build configures no
 * image provider, so the gate is closed — the tool exists so the
 * model reports the truth (and charges nothing) instead of
 * inventing a picture. Wiring a provider means: configure an
 * image endpoint + key, show the estimated cost, get explicit
 * approval, then call it. Until then this always refuses.
 */
const generateImage: ToolSpec = {
  name: 'generate_image',
  description:
    'Generate an image from a text prompt. NOT AVAILABLE in this build: ' +
    'no image provider is configured, so calling this only returns that ' +
    'fact. Never promise a picture from it.',
  parameters: {
    type: 'object',
    properties: {
      prompt: {
        type: 'string',
        description: 'Description of the image to generate.',
      },
    },
    required: ['prompt'],
  },
  run: async () => {
    throw new Error(
      'Image generation is not available in this build: no image provider ' +
        'is configured, so nothing was generated and nothing was charged.',
    );
  },
};

export const TOOLS: ToolSpec[] = [
  generateImage,
  calculator,
  currentDateTime,
  readTextFile,
  webFetch,
];

export function toolDefinitions(allowNetwork: boolean): any[] {
  return TOOLS.filter(t => allowNetwork || t.name !== 'web_fetch').map(t => ({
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
  try {
    return await tool.run(args, ctx);
  } catch (err) {
    return `Error: ${(err as Error).message}`;
  }
}
