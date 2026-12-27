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
import type { MaterialPreference, ThemePreference } from '../store/settings';
import { LargeTitle } from '../components/NavBar';
import { ListRow, ListSection } from '../components/ListSection';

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

  const themes: Array<{ key: ThemePreference; label: string; hint: string }> = [
    { key: 'system', label: 'System', hint: 'Follow the phone' },
    { key: 'light', label: 'Light', hint: 'Paper' },
    { key: 'dark', label: 'Dark', hint: 'AMOLED — true black' },
  ];

  const materials: Array<{ key: MaterialPreference; label: string; hint: string }> = [
    { key: 'solid', label: 'Solid', hint: 'Plain surfaces' },
    { key: 'glass', label: 'Glass', hint: 'Translucent iOS material' },
  ];

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <LargeTitle>Settings</LargeTitle>

        <ListSection
          header="Appearance"
          footer="Dark is AMOLED: the canvas is true black, so the pixels that are off use no power."
        >
          <View style={styles.segmented}>
            {themes.map(option => {
              const active = settings.theme === option.key;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => updateSettings({ theme: option.key })}
                  accessibilityRole="button"
                  accessibilityLabel={`${option.label} theme. ${option.hint}`}
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.segment,
                    active && { backgroundColor: theme.accentFill },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? theme.onAccent : theme.inkSoft },
                      typography.footnote,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.segmentCaption, { color: theme.inkFaint }]}>
            {themes.find(o => o.key === settings.theme)?.hint}
          </Text>
        </ListSection>

        <ListSection
          header="Material"
          footer="Glass is the iOS 26/27 material: the bar, the sheets and the composer float translucently over the content."
        >
          <View style={styles.segmented}>
            {materials.map(option => {
              const active = settings.material === option.key;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => updateSettings({ material: option.key })}
                  accessibilityRole="button"
                  accessibilityLabel={`${option.label} material. ${option.hint}`}
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.segment,
                    active && { backgroundColor: theme.accentFill },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? theme.onAccent : theme.inkSoft },
                      typography.footnote,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.segmentCaption, { color: theme.inkFaint }]}>
            {materials.find(o => o.key === settings.material)?.hint}
          </Text>
        </ListSection>

        <ListSection header="Persona">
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
        </ListSection>

        <ListSection header="Generation">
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
        </ListSection>

        <ListSection header="Performance">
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
        </ListSection>

        <ListSection header="Agent">
          <ListRow
            title="Tool calling"
            detail="Lets the model run the calculator, read files and fetch pages"
            accessory={
              <Switch
                value={settings.agentMode}
                onValueChange={v => updateSettings({ agentMode: v })}
                trackColor={{ true: theme.accent, false: theme.border }}
              />
            }
          />
          <ListRow
            title="Allow network tools"
            detail="Off by default. When on, the model may request web pages. Your prompts still never leave the device otherwise"
            accessory={
              <Switch
                value={settings.allowNetworkTools}
                onValueChange={v => updateSettings({ allowNetworkTools: v })}
                trackColor={{ true: theme.accent, false: theme.border }}
              />
            }
          />
          <ListRow
            title="Show thinking / reasoning"
            detail="For models with a reasoning channel. Costs extra tokens"
            accessory={
              <Switch
                value={settings.enableThinking}
                onValueChange={v => updateSettings({ enableThinking: v })}
                trackColor={{ true: theme.accent, false: theme.border }}
              />
            }
            last
          />
        </ListSection>

        <ListSection header="Memory">
          <ListRow
            title={
              engineStatus.state === 'ready'
                ? `Loaded: ${engineStatus.name}`
                : 'No model currently loaded'
            }
            detail={
              engineStatus.state === 'ready' ? engineStatus.detail : undefined
            }
          />
          <ListRow
            title="Unload model from memory"
            detail="Frees the RAM the model is holding"
            destructive
            onPress={releaseModel}
            last
          />
        </ListSection>

        <ListSection
          header="About"
          footer="Evorez Ai runs every token on this device via llama.cpp (llama.rn). No account, no API key, no usage meter. Models are downloaded from HuggingFace under their own licences — check them before you redistribute anything."
        >
          <ListRow title="Version" value="0.4.1" last />
        </ListSection>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

  title: { marginBottom: spacing.sm },

  segmented: {
    flexDirection: 'row',
    backgroundColor: 'rgba(118, 118, 128, 0.12)',
    borderRadius: radius.md,
    padding: 2,
    margin: spacing.md,
  },
  segment: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radius.md - 1,
  },
  segmentText: { fontSize: 13 },
  segmentCaption: {
    fontSize: 12,
    lineHeight: 16,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },

  textarea: {
    borderWidth: StyleSheet.hairlineWidth,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    padding: spacing.md,
    minHeight: 110,
    textAlignVertical: 'top',
    fontSize: 17,
    lineHeight: 22,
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
  stepperText: { fontSize: 14, fontWeight: '500' },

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
