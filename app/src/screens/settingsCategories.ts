/** Routes used by the dedicated Settings home and category screens. */
export type SettingsCategory =
  | 'home'
  | 'persona'
  | 'agents'
  | 'agentMode'
  | 'app'
  | 'appearance'
  | 'cloud'
  | 'spending'
  | 'generation'
  | 'performance'
  | 'benchmark'
  | 'doctor'
  | 'voice'
  | 'knowledge'
  | 'memory'
  | 'context'
  | 'modelMemory'
  | 'about'
  | 'privacy'
  | 'backup'
  | 'storage'
  | 'downloads'
  /** Consolidated destinations used by the redesigned Settings cards. */
  | 'assistant'
  | 'modelPerformance';

export const SETTINGS_CATEGORY_TITLES: Record<SettingsCategory, string> = {
  home: 'Settings',
  persona: 'Persona',
  agents: 'Agents',
  agentMode: 'Agent mode',
  // Keep the old `app` route valid for deep links while presenting the
  // destination under its user-facing Advanced name.
  app: 'Advanced',
  appearance: 'Appearance',
  cloud: 'Cloud models',
  spending: 'Cloud spending',
  generation: 'Generation',
  performance: 'Performance',
  benchmark: 'Benchmark',
  doctor: 'Model Doctor',
  voice: 'Voice',
  knowledge: 'Knowledge',
  memory: 'Personal memory',
  context: 'Context',
  modelMemory: 'Model memory',
  about: 'About',
  privacy: 'Privacy & security',
  backup: 'Backup & restore',
  storage: 'Storage',
  downloads: 'Download settings',
  assistant: 'Assistant',
  modelPerformance: 'Model & Performance',
};

/**
 * Sections shown by each consolidated destination. The order is also the
 * visual order: Model & Performance starts with the three runtime profiles.
 * Original category routes remain valid for existing deep links/callers.
 */
export const SETTINGS_CATEGORY_SECTIONS: Partial<
  Record<SettingsCategory, SettingsCategory[]>
> = {
  assistant: ['agentMode', 'agents', 'persona', 'memory'],
  modelPerformance: [
    'performance',
    'generation',
    'modelMemory',
    'context',
    'benchmark',
    'doctor',
    'downloads',
  ],
};

/** Existing section headings are mapped to their destination, not scrolled to. */
export const SETTINGS_SECTION_ROUTES: Record<string, SettingsCategory> = {
  App: 'app',
  System: 'app',
  Appearance: 'appearance',
  'Cloud models': 'cloud',
  'Cloud spending': 'spending',
  Persona: 'persona',
  Generation: 'generation',
  Performance: 'performance',
  Benchmark: 'benchmark',
  'Model Doctor': 'doctor',
  Agent: 'agentMode',
  'Agent mode': 'agentMode',
  Agents: 'agents',
  Voice: 'voice',
  Knowledge: 'knowledge',
  'Personal memory': 'memory',
  Context: 'context',
  Memory: 'modelMemory',
  'Model memory': 'modelMemory',
  Downloads: 'downloads',
  'Download settings': 'downloads',
  'Privacy & security': 'privacy',
  'Backup & restore': 'backup',
  Storage: 'storage',
  Advanced: 'app',
  About: 'about',
};
