import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing } from '../theme';
import type { MaterialPreference, ThemePreference } from '../store/settings';
import { LargeTitle } from '../components/NavBar';
import { ListRow, ListSection } from '../components/ListSection';
import { IOSSegmented } from '../components/IOSSegmented';
import { IOSSlider } from '../components/IOSSlider';
import { IOSSwitch } from '../components/IOSSwitch';
import { Icon, type IconName } from '../components/Icon';
import { PERF_PROFILES, applyProfile } from '../llama/perfProfiles';

/**
 * The settings screen.
 *
 * It is built the way an iPhone's Settings app is built: a large title,
 * then groups of rows inside rounded cards, with a small heading above
 * each group and a line of explanation under it.
 *
 * Every control here is a real control. The switches are the iOS
 * switch — a green track and a white knob — and the numbers are moved
 * with a slider that a finger can drag, not with a pair of buttons that
 * count up and down.
 */

function SwitchRow({
  title,
  detail,
  value,
  onValueChange,
  last,
  icon,
  iconColor,
}: {
  title: string;
  detail?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  last?: boolean;
  icon?: IconName;
  /** The colour of the square the icon sits in. */
  iconColor?: string;
}) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.switchRow,
        !last && [styles.separator, { borderBottomColor: theme.border }],
      ]}
    >
      {icon ? (
        <View style={[styles.switchIcon, { backgroundColor: iconColor ?? theme.accentWash }]}>
          <Icon name={icon} size={16} color="#FFFFFF" />
        </View>
      ) : null}

      <View style={styles.switchText}>
        <Text style={[styles.rowTitle, { color: theme.ink }]}>{title}</Text>
        {detail ? (
          <Text style={[styles.rowDetail, { color: theme.inkFaint }]}>
            {detail}
          </Text>
        ) : null}
      </View>

      <IOSSwitch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={title}
      />
    </View>
  );
}

export function SettingsScreen({
  onOpenCloud,
}: {
  /** Opens the cloud model providers. */
  onOpenCloud?: () => void;
}) {
  const theme = useTheme();
  const {
    settings,
    updateSettings,
    device,
    releaseModel,
    engineStatus,
    cloudProviders,
  } = useApp();

  const themes: Array<{ key: ThemePreference; label: string; hint: string }> = [
    { key: 'system', label: 'System', hint: 'Follow the phone' },
    { key: 'light', label: 'Light', hint: 'Paper' },
    { key: 'dark', label: 'Dark', hint: 'AMOLED — true black' },
  ];

  const materials: Array<{ key: MaterialPreference; label: string; hint: string }> = [
    { key: 'solid', label: 'Solid', hint: 'Plain surfaces' },
    { key: 'glass', label: 'Glass', hint: 'Translucent iOS material' },
  ];

  const providerCount = Object.values(cloudProviders ?? {}).filter(p =>
    p.apiKey?.trim(),
  ).length;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        // Android draws a solid grey scroll indicator on the edge of the
        // screen. iOS's fades away after a moment and is barely there to
        // begin with, so the app does not show one at all.
        showsVerticalScrollIndicator={false}
      >
        <LargeTitle>Settings</LargeTitle>

        <ListSection
          header="Appearance"
          footer="Dark is AMOLED: the canvas is true black, so the pixels that are off use no power."
        >
          <IOSSegmented
            value={settings.theme}
            options={themes.map(t => ({
              key: t.key,
              label: t.label,
              hint: t.hint,
            }))}
            onChange={key => updateSettings({ theme: key as ThemePreference })}
          />
          <Text style={[styles.segmentCaption, { color: theme.inkFaint }]}>
            {themes.find(o => o.key === settings.theme)?.hint}
          </Text>
        </ListSection>

        <ListSection
          header="Material"
          footer="Glass is the iOS 26 material: the bar, the sheets and the composer float translucently over the content, and the content itself stays solid so it stays readable."
        >
          <IOSSegmented
            value={settings.material}
            options={materials.map(m => ({
              key: m.key,
              label: m.label,
              hint: m.hint,
            }))}
            onChange={key => updateSettings({ material: key as MaterialPreference })}
          />
          <Text style={[styles.segmentCaption, { color: theme.inkFaint }]}>
            {materials.find(o => o.key === settings.material)?.hint}
          </Text>
        </ListSection>

        <ListSection
          header="Cloud models"
          footer="Run a model on somebody else's server instead of this phone. Put in a provider's key and its models join the ones already on the device in the model picker."
        >
          <ListRow
            title="Providers"
            detail={
              providerCount
                ? `${providerCount} set up`
                : 'Add a key to run a model in the cloud'
            }
            icon="key"
            value={providerCount ? String(providerCount) : undefined}
            onPress={onOpenCloud}
          />
          <ListRow
            title="Send prompts to a provider"
            detail="Only applies when a cloud model is picked. A model on this phone never leaves it. Turn this off to be certain nothing does."
            last
          >
            <IOSSwitch
              value={settings.allowCloudModels}
              onValueChange={v => updateSettings({ allowCloudModels: v })}
              accessibilityLabel="Send prompts to a provider"
            />
          </ListRow>
        </ListSection>

        <ListSection header="Cloud spending">
          <ListRow
            title="Free models only"
            detail="Block sends to paid models — and to models whose price is unknown. Unknown is never treated as free."
          >
            <IOSSwitch
              value={settings.freeModelsOnly}
              onValueChange={v => updateSettings({ freeModelsOnly: v })}
              accessibilityLabel="Free models only"
            />
          </ListRow>
          <IOSSlider
            label="Daily cloud limit"
            value={settings.dailyLimitUsd}
            min={0}
            max={50}
            step={1}
            format={v => (v <= 0 ? 'Off' : `$${v.toFixed(0)}/day`)}
            onChange={v => updateSettings({ dailyLimitUsd: Math.round(v) })}
            hint="An estimate, not a bill: the app counts tokens roughly and uses prices only when a provider publishes them. Unpriced requests are counted, never costed at $0."
          />
        </ListSection>

        <ListSection header="Persona">
          <View style={styles.personaHead}>
            <View style={[styles.switchIcon, { backgroundColor: '#5E5CE6' }]}>
              <Icon name="person" size={16} color="#FFFFFF" />
            </View>
            <Text style={[styles.personaLabel, { color: theme.ink }]}>
              System prompt
            </Text>
          </View>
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
            accessibilityLabel="System prompt"
          />
          <Text style={[styles.hint, { color: theme.inkFaint }]}>
            This is level-1 "editing" of the model — change its behaviour with no
            training at all.
          </Text>
        </ListSection>

        <ListSection header="Generation">
          <IOSSlider
            label="Temperature"
            value={settings.temperature}
            min={0}
            max={2}
            step={0.05}
            format={v => v.toFixed(2)}
            onChange={v => updateSettings({ temperature: v })}
            hint="Lower is steadier. Higher is more inventive, and more likely to wander off."
          />
          <IOSSlider
            label="Top-p"
            value={settings.topP}
            min={0}
            max={1}
            step={0.05}
            format={v => v.toFixed(2)}
            onChange={v => updateSettings({ topP: v })}
            hint="The pool of words the model may pick from, narrowed from the top."
          />
          <IOSSlider
            label="Max new tokens"
            value={settings.maxTokens}
            min={32}
            max={2048}
            step={32}
            format={v => String(v)}
            onChange={v =>
              updateSettings({ maxTokens: v, perfProfile: 'custom' })
            }
            hint="How long an answer may get before it is cut off."
          />
        </ListSection>

        <ListSection header="Performance">
          <View style={styles.profileRow}>
            {PERF_PROFILES.map(profile => {
              const selected = settings.perfProfile === profile.id;
              return (
                <Pressable
                  key={profile.id}
                  onPress={() =>
                    updateSettings({
                      ...applyProfile(profile.id, device?.cores),
                      perfProfile: profile.id,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${profile.label} profile`}
                  accessibilityState={{ selected }}
                  style={[
                    styles.profileChip,
                    {
                      borderColor: theme.border,
                      backgroundColor: selected
                        ? theme.accentWash
                        : theme.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.profileChipText,
                      { color: selected ? theme.accent : theme.ink },
                    ]}
                  >
                    {profile.label}
                  </Text>
                </Pressable>
              );
            })}
            <View
              style={[
                styles.profileChip,
                {
                  borderColor: theme.border,
                  backgroundColor:
                    settings.perfProfile === 'custom'
                      ? theme.accentWash
                      : theme.surface,
                },
              ]}
              accessibilityLabel="Custom profile — sliders below set the values"
            >
              <Text
                style={[
                  styles.profileChipText,
                  {
                    color:
                      settings.perfProfile === 'custom'
                        ? theme.accent
                        : theme.inkSoft,
                  },
                ]}
              >
                Custom
              </Text>
            </View>
          </View>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            {settings.perfProfile === 'custom'
              ? 'Your own mix of the sliders below.'
              : PERF_PROFILES.find(p => p.id === settings.perfProfile)
                  ?.blurb}
          </Text>
          <IOSSlider
            label="Context size"
            value={settings.contextSize}
            min={512}
            max={8192}
            step={512}
            format={v => String(v)}
            onChange={v =>
              updateSettings({ contextSize: v, perfProfile: 'custom' })
            }
            hint="The KV cache grows linearly with this. Doubling it roughly doubles the memory the model needs — on a phone, keep it small."
          />
          <IOSSlider
            label="CPU threads"
            value={settings.threads}
            min={1}
            max={device?.cores ?? 8}
            step={1}
            format={v => String(v)}
            onChange={v =>
              updateSettings({ threads: v, perfProfile: 'custom' })
            }
            hint="Phones mix fast and slow cores. Start at 4 and compare with 2 or 6 — more threads than big cores is usually slower."
          />
          <IOSSlider
            label="GPU layers (iOS only)"
            value={settings.gpuLayers}
            min={0}
            max={99}
            step={1}
            format={v => (v === 99 ? 'All' : String(v))}
            onChange={v => updateSettings({ gpuLayers: v })}
            hint="Android GPU backends are device-specific and crash with flash attention, so Evorez Ai keeps Android on CPU. On iOS, 99 offloads everything to Metal."
          />
          <ListRow
            title="Batch size"
            detail="Set by the engine on this build — not adjustable."
            value="256"
          />
          <ListRow
            title="KV cache quantisation"
            detail="Not supported by this llama.cpp build."
            value="—"
          />
          <ListRow
            title="FlashAttention"
            detail="Not exposed by this build's loader."
            value="—"
          />
          <ListRow
            title="Memory mapping"
            detail="Models are memory-mapped and locked while loaded."
            value="On"
            last
          />
        </ListSection>

        <ListSection header="Agent">
          <SwitchRow
            title="Tool calling"
            detail="Lets the model run the calculator, read files and fetch pages"
            value={settings.agentMode}
            onValueChange={v => updateSettings({ agentMode: v })}
            icon="bolt"
            iconColor="#FF9F0A"
          />
          <SwitchRow
            title="Allow network tools"
            detail="Off by default. When on, the model may request web pages. Your prompts still never leave the device otherwise"
            value={settings.allowNetworkTools}
            onValueChange={v => updateSettings({ allowNetworkTools: v })}
            icon="shield"
            iconColor="#34C759"
          />
          <SwitchRow
            title="Show thinking / reasoning"
            detail="For models with a reasoning channel. Costs extra tokens"
            value={settings.enableThinking}
            onValueChange={v => updateSettings({ enableThinking: v })}
            icon="sparkle"
            iconColor="#FF375F"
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
            icon="cpu"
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
          footer="Evorez Ai runs every token on this device via llama.cpp (llama.rn). No account, no API key, no usage meter. Models are downloaded from HuggingFace under their own licences — check them before you redistribute anything. A model from a provider is the one exception, and only when you pick one."
        >
          <ListRow title="Version" value="0.5.0" last />
        </ListSection>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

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
    paddingHorizontal: spacing.lg,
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
  hint: { fontSize: 12.5, lineHeight: 17, marginTop: 4, marginBottom: spacing.sm },

  profileRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  profileChip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  profileChipText: { fontSize: 12.5, fontWeight: '600' },
  profileBlurb: {
    fontSize: 12,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth },
  switchText: { flex: 1 },
  switchIcon: {
    width: 29,
    height: 29,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personaHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  personaLabel: { fontSize: 17 },
  rowTitle: { fontSize: 17, lineHeight: 22 },
  rowDetail: { fontSize: 13, lineHeight: 17, marginTop: 2 },
});
