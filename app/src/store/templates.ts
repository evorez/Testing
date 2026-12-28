/**
 * Reusable prompt templates (V2 section 21 / EV-REQ-037.3).
 *
 * A template is a named draft snippet, optionally with
 * {{double-brace}} placeholders the person fills in after
 * inserting it. Templates never send anything by themselves:
 * inserting one only ever edits the draft.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export type PromptTemplate = {
  id: string;
  name: string;
  body: string;
  favorite?: boolean;
  createdAt: number;
};

const KEY = 'phoneai.templates.v1';
export const MAX_TEMPLATES = 24;

export async function loadTemplates(): Promise<PromptTemplate[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is PromptTemplate =>
        t != null &&
        typeof t.id === 'string' &&
        typeof t.name === 'string' &&
        typeof t.body === 'string',
    );
  } catch {
    return [];
  }
}

export async function saveTemplates(
  templates: PromptTemplate[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify(templates.slice(0, MAX_TEMPLATES)),
    );
  } catch {
    // ignore
  }
}

export function addTemplate(
  templates: PromptTemplate[],
  template: PromptTemplate,
): { templates: PromptTemplate[]; ok: boolean; reason?: string } {
  if (!template.name.trim()) {
    return { templates, ok: false, reason: 'Give the template a name first.' };
  }
  if (!template.body.trim()) {
    return { templates, ok: false, reason: 'The template body is empty.' };
  }
  if (templates.length >= MAX_TEMPLATES) {
    return {
      templates,
      ok: false,
      reason: `The library holds ${MAX_TEMPLATES} templates. Delete one before adding another.`,
    };
  }
  return { templates: [template, ...templates], ok: true };
}

export function removeTemplate(
  templates: PromptTemplate[],
  id: string,
): PromptTemplate[] {
  return templates.filter(t => t.id !== id);
}

export function toggleTemplateFavorite(
  templates: PromptTemplate[],
  id: string,
): PromptTemplate[] {
  return templates.map(t =>
    t.id === id ? { ...t, favorite: !t.favorite } : t,
  );
}

/** Favourites first, then newest — the order slash commands show. */
export function sortTemplates(templates: PromptTemplate[]): PromptTemplate[] {
  return [...templates].sort((a, b) => {
    if (!!a.favorite !== !!b.favorite) return a.favorite ? -1 : 1;
    return b.createdAt - a.createdAt;
  });
}

export function templateVariables(body: string): string[] {
  const found = body.match(/\{\{\s*([A-Za-z0-9 _-]+?)\s*\}\}/g) ?? [];
  const names = found.map(v => v.replace(/^\{\{\s*|\s*\}\}$/g, ''));
  return Array.from(new Set(names));
}

/** Export shape: plain JSON a person can keep or hand to another install. */
export function exportTemplates(templates: PromptTemplate[]): string {
  return JSON.stringify(
    templates.map(t => ({
      name: t.name,
      body: t.body,
      favorite: !!t.favorite,
    })),
    null,
    2,
  );
}

/** Parse an export back in; unusable entries are skipped, never fatal. */
export function importTemplates(
  existing: PromptTemplate[],
  json: string,
  now: number,
): { templates: PromptTemplate[]; added: number; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { templates: existing, added: 0, error: 'That is not valid JSON.' };
  }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed != null &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { templates?: unknown }).templates)
      ? (parsed as { templates: unknown[] }).templates
      : null;
  if (!list) {
    return {
      templates: existing,
      added: 0,
      error: 'Expected a JSON list of templates.',
    };
  }
  let templates = existing;
  let added = 0;
  for (const item of list) {
    if (item == null || typeof item !== 'object') continue;
    const candidate = item as {
      name?: unknown;
      body?: unknown;
      favorite?: unknown;
    };
    if (typeof candidate.name !== 'string' || typeof candidate.body !== 'string') {
      continue;
    }
    const res = addTemplate(templates, {
      id: `t_${now}_${added}`,
      name: candidate.name,
      body: candidate.body,
      favorite: candidate.favorite === true,
      createdAt: now + added,
    });
    if (res.ok) {
      templates = res.templates;
      added += 1;
    }
  }
  return { templates, added };
}
