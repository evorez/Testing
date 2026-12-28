/**
 * Sampling presets (V2 section 21 / EV-REQ-037.1, .2).
 *
 * A preset is a named bundle over the existing raw controls —
 * nothing more. Applying one writes temperature/top-p (and the
 * thinking switch for Reasoning) through the same settings the
 * sliders own. The active preset is DERIVED from the current
 * values, so touching a slider honestly reclassifies the setup
 * as Custom instead of leaving a stale preset label behind.
 */

export type SamplingPresetName =
  | 'precise'
  | 'balanced'
  | 'creative'
  | 'coding'
  | 'reasoning'
  | 'storytelling'
  | 'custom';

export type PresetValues = {
  temperature: number;
  topP: number;
  /** Only Reasoning prescribes the thinking switch. */
  enableThinking?: boolean;
};

export const SAMPLING_PRESETS: Array<{
  name: Exclude<SamplingPresetName, 'custom'>;
  label: string;
  hint: string;
  values: PresetValues;
}> = [
  {
    name: 'precise',
    label: 'Precise',
    hint: 'Steady, literal answers. Low temperature, narrow pool.',
    values: { temperature: 0.2, topP: 0.9 },
  },
  {
    name: 'balanced',
    label: 'Balanced',
    hint: 'The everyday default: some warmth, still on topic.',
    values: { temperature: 0.7, topP: 0.95 },
  },
  {
    name: 'creative',
    label: 'Creative',
    hint: 'Loose and inventive. Expect surprises — and drift.',
    values: { temperature: 1.1, topP: 1.0 },
  },
  {
    name: 'coding',
    label: 'Coding',
    hint: 'Deterministic-leaning for code: low temperature, tight pool.',
    values: { temperature: 0.3, topP: 0.9 },
  },
  {
    name: 'reasoning',
    label: 'Reasoning',
    hint: 'Modest sampling with thinking/reasoning switched on.',
    values: { temperature: 0.6, topP: 0.95, enableThinking: true },
  },
  {
    name: 'storytelling',
    label: 'Storytelling',
    hint: 'Warm and varied for prose; the widest word pool.',
    values: { temperature: 0.9, topP: 1.0 },
  },
];

const EPS = 0.001;

function matches(values: PresetValues, temperature: number, topP: number) {
  return (
    Math.abs(values.temperature - temperature) < EPS &&
    Math.abs(values.topP - topP) < EPS
  );
}

/**
 * Which preset the current values represent. Reasoning also
 * requires the thinking switch ON; Precise/Balanced/etc. match on
 * sampling values alone. Anything else is Custom — said plainly.
 */
export function detectPreset(args: {
  temperature: number;
  topP: number;
  enableThinking: boolean;
}): SamplingPresetName {
  for (const preset of SAMPLING_PRESETS) {
    if (!matches(preset.values, args.temperature, args.topP)) continue;
    if (
      preset.values.enableThinking !== undefined &&
      preset.values.enableThinking !== args.enableThinking
    ) {
      continue;
    }
    return preset.name;
  }
  return 'custom';
}

export function presetByName(
  name: Exclude<SamplingPresetName, 'custom'>,
): (typeof SAMPLING_PRESETS)[number] {
  const found = SAMPLING_PRESETS.find(p => p.name === name);
  // Unreachable for typed callers; balanced is the safe default.
  return found ?? SAMPLING_PRESETS[1];
}
