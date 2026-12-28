/**
 * Slash commands in the composer (V2 section 21 / EV-REQ-037.4).
 *
 * The rule that makes this safe: a draft starting with '/' NEVER
 * sends as-is through a command. Commands run only from an
 * explicit tap on a chip, act on the draft (or on new-chat /
 * thinking), and `/send` — itself an explicit tap — sends the
 * draft minus the command token through the normal send path
 * (cloud preflight included). The Send button always sends the
 * raw draft text; it interprets nothing.
 */

import { sortTemplates, type PromptTemplate } from '../store/templates';

export type SlashCommand =
  | { kind: 'clear'; label: string }
  | { kind: 'new'; label: string }
  | { kind: 'think'; label: string }
  | { kind: 'send'; label: string }
  | { kind: 'template'; label: string; template: PromptTemplate };

const BUILTINS: SlashCommand[] = [
  { kind: 'clear', label: 'clear draft' },
  { kind: 'new', label: 'new chat' },
  { kind: 'think', label: 'toggle thinking' },
  { kind: 'send', label: 'send draft' },
];

/**
 * Commands matching the current '/…' draft, or null when the
 * draft is not a slash draft at all. Templates match by name.
 */
export function matchingCommands(
  draft: string,
  templates: PromptTemplate[],
): SlashCommand[] | null {
  if (!draft.startsWith('/')) return null;
  const needle = draft.slice(1).split(/\s+/)[0].toLowerCase();
  const builtins = BUILTINS.filter(c => c.label.startsWith(needle));
  const fromTemplates = sortTemplates(templates)
    .filter(t => t.name.toLowerCase().includes(needle))
    .map(
      (t): SlashCommand => ({
        kind: 'template',
        label: t.name,
        template: t,
      }),
    );
  return [...builtins, ...fromTemplates];
}

/** The draft with the leading '/command' token removed (for /send). */
export function draftWithoutCommand(draft: string): string {
  return draft.replace(/^\/\S*\s*/, '').trim();
}

/**
 * Insert a template body into the draft, replacing the slash
 * token the person typed. Placeholders stay visible for editing.
 */
export function insertTemplate(draft: string, body: string): string {
  const rest = draft.replace(/^\/\S*\s*/, '');
  const cleanBody = body.trimEnd();
  return rest.trim() ? `${rest.trimEnd()}\n\n${cleanBody}` : cleanBody;
}
