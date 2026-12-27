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
import { colors, radius, spacing } from '../theme';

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
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <View style={styles.field}>
      <View style={styles.fieldHeader}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>
          {format ? format(value) : String(value)}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.trackFill, { width: `${pct}%` }]} />
      </View>
      <View style={styles.stepperRow}>
        <Pressable
          style={styles.stepper}
          onPress={() => onChange(Math.max(min, +(value - step).toFixed(4)))}
        >
          <Text style={styles.stepperText}>−</Text>
        </Pressable>
        <Pressable
          style={styles.stepper}
          onPress={() => onChange(Math.min(max, +(value + step).toFixed(4)))}
        >
          <Text style={styles.stepperText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function SettingsScreen() {
  const { settings, updateSettings, device, releaseModel, engineStatus } =
    useApp();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Settings</Text>

        <Text style={styles.section}>Persona</Text>
        <TextInput
          style={styles.textarea}
          value={settings.systemPrompt}
          onChangeText={t => updateSettings({ systemPrompt: t })}
          multiline
          placeholder="System prompt"
          placeholderTextColor={colors.textFaint}
        />
        <Text style={styles.hint}>
          This is level-1 "editing" of the model — change its behaviour with no
          training at all.
        </Text>

        <Text style={styles.section}>Generation</Text>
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

        <Text style={styles.section}>Performance</Text>
        <Slider
          label="Context size"
          value={settings.contextSize}
          min={512}
          max={8192}
          step={512}
          format={v => `${v}`}
          onChange={v => updateSettings({ contextSize: v })}
        />
        <Text style={styles.hint}>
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
        <Text style={styles.hint}>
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
        <Text style={styles.hint}>
          Android GPU backends are device-specific and crash with flash
          attention, so PhoneAI keeps Android on CPU. On iOS, 99 = offload
          everything to Metal.
        </Text>

        <Text style={styles.section}>Agent</Text>
        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.label}>Tool calling</Text>
            <Text style={styles.hint}>
              Lets the model run calculator, read files and fetch pages.
            </Text>
          </View>
          <Switch
            value={settings.agentMode}
            onValueChange={v => updateSettings({ agentMode: v })}
            trackColor={{ true: colors.accent, false: colors.border }}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.label}>Allow network tools</Text>
            <Text style={styles.hint}>
              Off by default. When on, the model may request web pages. Your
              prompts still never leave the device otherwise.
            </Text>
          </View>
          <Switch
            value={settings.allowNetworkTools}
            onValueChange={v => updateSettings({ allowNetworkTools: v })}
            trackColor={{ true: colors.accent, false: colors.border }}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.label}>Show thinking / reasoning</Text>
            <Text style={styles.hint}>
              For models with a reasoning channel. Costs extra tokens.
            </Text>
          </View>
          <Switch
            value={settings.enableThinking}
            onValueChange={v => updateSettings({ enableThinking: v })}
            trackColor={{ true: colors.accent, false: colors.border }}
          />
        </View>

        <Text style={styles.section}>Memory</Text>
        <Text style={styles.hint}>
          {engineStatus.state === 'ready'
            ? `Loaded: ${engineStatus.name} — ${engineStatus.detail}`
            : 'No model currently loaded.'}
        </Text>
        <Pressable style={styles.releaseButton} onPress={releaseModel}>
          <Text style={styles.releaseText}>Unload model from memory</Text>
        </Pressable>

        <Text style={styles.section}>About</Text>
        <Text style={styles.hint}>
          PhoneAI runs every token on this device via llama.cpp (llama.rn).
          No account, no API key, no usage meter. Models are downloaded from
          HuggingFace under their own licences.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: spacing.md,
  },
  section: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },

  textarea: {
    backgroundColor: colors.bgInput,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    padding: spacing.md,
    minHeight: 100,
    textAlignVertical: 'top',
    fontSize: 14,
    lineHeight: 20,
  },
  label: { color: colors.text, fontSize: 14, fontWeight: '600' },
  hint: {
    color: colors.textFaint,
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
    marginBottom: spacing.sm,
  },
  value: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },

  field: { marginBottom: spacing.md },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  trackFill: { height: '100%', backgroundColor: colors.accent },
  stepperRow: { flexDirection: 'row', marginTop: 6, gap: spacing.sm },
  stepper: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
  },
  stepperText: { color: colors.textDim, fontSize: 14, fontWeight: '700' },

  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  switchTextWrap: { flex: 1, marginRight: spacing.md },

  releaseButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  releaseText: { color: colors.textDim, fontWeight: '600', fontSize: 14 },
});
