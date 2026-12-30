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
  /** Consolidated destinations used by the redesigned Settings cards. */
  | 'assistant'
  | 'modelPerformance';

export const SETTINGS_CATEGORY_TITLES: Record<SettingsCategory, string> = {
  home: 'Settings',
  persona: 'Persona',
  agents: 'Agents',
  agentMode: 'Agent mode',
  app: 'App preferences',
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
  assistant: 'Assistant',
  modelPerformance: 'Model & Performance',
};

/**
 * Sections shown by each consolidated destination. The original category
 * routes remain valid so existing deep links and callers keep working.
 */
export const SETTINGS_CATEGORY_SECTIONS: Partial<
  Record<SettingsCategory, SettingsCategory[]>
> = {
  assistant: ['agentMode', 'agents', 'persona', 'memory'],
  modelPerformance: [
    'generation',
    'performance',
    'benchmark',
    'context',
    'doctor',
  ],
};

/** Existing section headings are mapped to their destination, not scrolled to. */
export const SETTINGS_SECTION_ROUTES: Record<string, SettingsCategory> = {
  App: 'app',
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
  About: 'about',
};
