/**
 * Dark theme. PhoneAI is a focused, terminal-ish local AI client —
 * high contrast, low chrome, monospace accents for the technical bits.
 */

export const colors = {
  bg: '#0B0D12',
  bgElevated: '#131722',
  bgInput: '#1A1F2E',
  border: '#232A3B',
  borderSoft: '#1B2130',

  text: '#E6EAF2',
  textDim: '#8A93A8',
  textFaint: '#5A6478',

  accent: '#7C5CFF',
  accentDim: '#4C3A9E',
  accentSoft: 'rgba(124, 92, 255, 0.14)',

  user: '#1E2A45',
  assistant: '#131722',

  success: '#3DD68C',
  warning: '#F5A623',
  danger: '#FF5C7A',
  info: '#4BA3FF',

  uncensored: '#FF7A45',
  uncensoredSoft: 'rgba(255, 122, 69, 0.14)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
};

export const font = {
  mono: 'monospace',
};

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 100 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

/**
 * Runtime RAM needed by a GGUF file.
 * Weights are mmapped (file-backed) so they cost far less resident memory,
 * but the KV cache + activations still need real RAM. 1.5x is the
 * widely used practical rule of thumb.
 */
export function estimateRamMb(sizeBytes?: number): number {
  if (!sizeBytes) return 0;
  return Math.round((sizeBytes / (1024 * 1024)) * 1.5);
}
