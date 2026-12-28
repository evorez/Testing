/**
 * Settings search index (V2 section 24 / EV-REQ-040.3).
 *
 * Settings is one long scroll of grouped sections. Searching means
 * keeping only the sections whose title or known contents match —
 * every query word must match somewhere in the section's terms, so
 * "temperature stop" finds Generation and "voice" hides everything
 * else. An empty query shows all sections (the default screen).
 */

export type SettingsSectionIndexEntry = {
  /** The ListSection header this entry filters. */
  header: string;
  /** Extra searchable words: control labels and common synonyms. */
  terms: string;
};

export const SETTINGS_SECTION_INDEX: SettingsSectionIndexEntry[] = [
  { header: 'Appearance', terms: 'theme dark light system porcelain obsidian midnight aurora glass colour color accent' },
  { header: 'Material', terms: 'material glass transparency liquid clear tinted blur opaque' },
  { header: 'Cloud models', terms: 'cloud provider api key openrouter anthropic openai byok connect model' },
  { header: 'Cloud spending', terms: 'spending cost price daily limit budget free models estimate spend' },
  { header: 'Persona', terms: 'persona system prompt personality instructions character' },
  { header: 'Generation', terms: 'generation temperature top-p top p sampling preset tokens max stop sequences thinking reasoning system prompt override per-model' },
  { header: 'Performance', terms: 'performance threads context size gpu layers profile battery saver balanced maximum custom mmap kv flash attention vulkan' },
  { header: 'Benchmark', terms: 'benchmark speed measure test tokens per second throughput reset cancel' },
  { header: 'Model Doctor', terms: 'doctor diagnose repair fix load problem health check' },
  { header: 'Agent', terms: 'agent chat mode think research code study write tools plan' },
  { header: 'Agents', terms: 'agents presets niko forge atlas nova scholar cipher personality instructions temperature duplicate delete' },
  { header: 'Prompt templates', terms: 'templates prompts variables placeholders favorites favourite export import slash commands' },
  { header: 'Voice', terms: 'voice speech tts dictation microphone read aloud speak conversation hands-free recogniser locale hindi english' },
  { header: 'Storage', terms: 'storage disk space models cache breakdown free downloads partials' },
  { header: 'Offline readiness', terms: 'offline readiness airplane local only check ready repair network gate' },
  { header: 'Backup', terms: 'backup export restore encrypted password archive migrate biometric lock unlock vault keys credentials fingerprint' },
  { header: 'Knowledge', terms: 'knowledge documents pdf text retrieval embeddings ask document library chunks import' },
  { header: 'Personal memory', terms: 'memory remember preferences facts goals forget opt-in clear scopes' },
  { header: 'Context', terms: 'context meter window tokens usage instructions history quote retrieval room' },
  { header: 'Memory', terms: 'memory device ram usage hardware' },
  { header: 'About', terms: 'about version build evorez' },
];

/** Headers whose title/terms match every word of the query. */
export function matchingSettingSections(query: string): string[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return SETTINGS_SECTION_INDEX.map(s => s.header);
  return SETTINGS_SECTION_INDEX.filter(section => {
    const haystack = `${section.header} ${section.terms}`.toLowerCase();
    return words.every(w => haystack.includes(w));
  }).map(s => s.header);
}

/** Whether one section (by ListSection header) shows for this query. */
export function sectionVisibleForQuery(query: string, header: string): boolean {
  if (!query.trim()) return true;
  return matchingSettingSections(query).includes(header);
}
