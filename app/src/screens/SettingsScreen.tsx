import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import type { ThemePreference } from '../store/settings';

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const theme = useTheme();
  const pct = ((value - min) / (max - min)) * 100;

  return (
    <View style={styles.field}>
      <View style={styles.fieldHeader}>
        <Text style={[styles.label, { color: theme.ink }, typography.label]}>
          {label}
        </Text>
        <Text style={[styles.value, { color: theme.accent }, typography.label]}>
          {format ? format(value) : String(value)}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: theme.border }]}>
        <View
          style={[styles.trackFill, { backgroundColor: theme.accent, width: `${pct}%` }]}
        />
      </View>
      <View style={styles.stepperRow}>
        <Pressable
          style={[styles.stepper, { borderColor: theme.border }]}
          onPress={() => onChange(Math.max(min, +(value - step).toFixed(4)))}
        >
          <Text style={[styles.stepperText, { color: theme.inkSoft }]}>−</Text>
        </Pressable>
        <Pressable
          style={[styles.stepper, { borderColor: theme.border }]}
          onPress={() => onChange(Math.min(max, +(value + step).toFixed(4)))}
        >
          <Text style={[styles.stepperText, { color: theme.inkSoft }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function SettingsScreen() {
  const theme = useTheme();
  const { settings, updateSettings, device, releaseModel, engineStatus } =
    useApp();

  const themes: Array<{ key: ThemePreference; label: string }> = [
    { key: 'system', label: 'System' },
    { key: 'light', label: 'Light' },
    { key: 'dark', label: 'Dark' },
  ];

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: theme.ink }, typography.display]}>
          Settings
        </Text>

        <Text style={[styles.section, { color: theme.accent }]}>APPEARANCE</Text>
        <View style={styles.segmented}>
          {themes.map(option => {
            const active = settings.theme === option.key;
            return (
              <Pressable
                key={option.key}
                onPress={() => updateSettings({ theme: option.key })}
                style={[
                  styles.segment,
                  active && { backgroundColor: theme.accent },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? theme.onAccent : theme.inkSoft },
                    typography.label,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.section, { color: theme.accent }]}>PERSONA</Text>
        <TextInput
          style={[
            styles.textarea,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              color: theme.ink,
            },
          ]}
          value={settings.systemPrompt}
          onChangeText={t => updateSettings({ systemPrompt: t })}
          multiline
          placeholder="System prompt"
          placeholderTextColor={theme.inkFaint}
        />
        <Text style={[styles.hint, { color: theme.inkFaint }]}>
          This is level-1 "editing" of the model — change its behaviour with no
          training at all.
        </Text>

        <Text style={[styles.section, { color: theme.accent }]}>GENERATION</Text>
        <Slider
          label="Temperature"
          value={settings.temperature}
          min={0}
          max={2}
          step={0.05}
          format={v => v.toFixed(2)}
          onChange={v => updateSettings({ temperature: v })}
        />
        <Slider
          label="Top-p"
          value={settings.topP}
          min={0}
          max={1}
          step={0.05}
          format={v => v.toFixed(2)}
          onChange={v => updateSettings({ topP: v })}
        />
        <Slider
          label="Max new tokens"
          value={settings.maxTokens}
          min={32}
          max={2048}
          step={32}
          onChange={v => updateSettings({ maxTokens: v })}
        />

        <Text style={[styles.section, { color: theme.accent }]}>PERFORMANCE</Text>
        <Slider
          label="Context size"
          value={settings.contextSize}
          min={512}
          max={8192}
          step={512}
          onChange={v => updateSettings({ contextSize: v })}
        />
        <Text style={[styles.hint, { color: theme.inkFaint }]}>
          The KV cache grows linearly with this. Doubling it roughly doubles the
          memory the model needs — on a phone, keep it small.
        </Text>

        <Slider
          label="CPU threads"
          value={settings.threads}
          min={1}
          max={device?.cores ?? 8}
          step={1}
          onChange={v => updateSettings({ threads: v })}
        />
        <Text style={[styles.hint, { color: theme.inkFaint }]}>
          Phones mix fast and slow cores. Start at 4 and compare with 2 or 6 —
          more threads than big cores is usually slower.
        </Text>

        <Slider
          label="GPU layers (iOS only)"
          value={settings.gpuLayers}
          min={0}
          max={99}
          step={1}
          onChange={v => updateSettings({ gpuLayers: v })}
        />
        <Text style={[styles.hint, { color: theme.inkFaint }]}>
          Android GPU backends are device-specific and crash with flash
          attention, so Evorez Ai keeps Android on CPU. On iOS, 99 offloads
          everything to Metal.
        </Text>

        <Text style={[styles.section, { color: theme.accent }]}>AGENT</Text>
        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={[styles.label, { color: theme.ink }, typography.label]}>
              Tool calling
            </Text>
            <Text style={[styles.hint, { color: theme.inkFaint }]}>
              Lets the model run the calculator, read files and fetch pages.
            </Text>
          </View>
          <Switch
            value={settings.agentMode}
            onValueChange={v => updateSettings({ agentMode: v })}
            trackColor={{ true: theme.accent, false: theme.border }}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={[styles.label, { color: theme.ink }, typography.label]}>
              Allow network tools
            </Text>
            <Text style={[styles.hint, { color: theme.inkFaint }]}>
              Off by default. When on, the model may request web pages. Your
              prompts still never leave the device otherwise.
            </Text>
          </View>
          <Switch
            value={settings.allowNetworkTools}
            onValueChange={v => updateSettings({ allowNetworkTools: v })}
            trackColor={{ true: theme.accent, false: theme.border }}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={[styles.label, { color: theme.ink }, typography.label]}>
              Show thinking / reasoning
            </Text>
            <Text style={[styles.hint, { color: theme.inkFaint }]}>
              For models with a reasoning channel. Costs extra tokens.
            </Text>
          </View>
          <Switch
            value={settings.enableThinking}
            onValueChange={v => updateSettings({ enableThinking: v })}
            trackColor={{ true: theme.accent, false: theme.border }}
          />
        </View>

        <Text style={[styles.section, { color: theme.accent }]}>MEMORY</Text>
        <Text style={[styles.hint, { color: theme.inkFaint }]}>
          {engineStatus.state === 'ready'
            ? `Loaded: ${engineStatus.name} — ${engineStatus.detail}`
            : 'No model currently loaded.'}
        </Text>
        <Pressable
          style={[styles.releaseButton, { borderColor: theme.border }]}
          onPress={releaseModel}
        >
          <Text style={[styles.releaseText, { color: theme.inkSoft }, typography.label]}>
            Unload model from memory
          </Text>
        </Pressable>

        <Text style={[styles.section, { color: theme.accent }]}>ABOUT</Text>
        <Text style={[styles.hint, { color: theme.inkFaint }]}>
          Evorez Ai runs every token on this device via llama.cpp (llama.rn). No
          account, no API key, no usage meter. Models are downloaded from
          HuggingFace under their own licences — check them before you
          redistribute anything.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

  title: { marginBottom: spacing.sm },

  section: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },

  segmented: {
    flexDirection: 'row',
    backgroundColor: 'rgba(127,127,127,0.12)',
    borderRadius: radius.md,
    padding: 3,
  },
  segment: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radius.sm,
  },
  segmentText: { fontSize: 13 },

  textarea: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    minHeight: 110,
    textAlignVertical: 'top',
    fontSize: 14,
    lineHeight: 20,
  },
  label: {},
  hint: { fontSize: 11.5, lineHeight: 16, marginTop: 4, marginBottom: spacing.sm },
  value: { fontVariant: ['tabular-nums'] },

  field: { marginBottom: spacing.md },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  trackFill: { height: '100%' },
  stepperRow: { flexDirection: 'row', marginTop: 6, gap: spacing.sm },
  stepper: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
  },
  stepperText: { fontSize: 14, fontWeight: '700' },

  switchRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  switchTextWrap: { flex: 1, marginRight: spacing.md },

  releaseButton: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  releaseText: {},
});
