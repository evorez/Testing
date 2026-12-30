import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  ScrollView,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing } from '../theme';
import type { ThemePreference } from '../store/settings';
import { ListRow, ListSection } from '../components/ListSection';
import { IOSSlider } from '../components/IOSSlider';
import { IOSSwitch } from '../components/IOSSwitch';
import { IOSSegmented } from '../components/IOSSegmented';
import { Icon, type IconName } from '../components/Icon';
import { EvorezHeader } from '../components/EvorezHeader';
import { PERF_PROFILES, applyProfile } from '../llama/perfProfiles';
import { cancelBenchmark, runBenchmark } from '../llama/benchmark';
import { CATALOG } from '../llama/catalog';
import { pick, keepLocalCopy } from '@react-native-documents/picker';
import * as fs from '../llama/fs';
import {
  ingestDocument,
  searchChunks,
} from '../llama/docIngest';
import { applyAgent } from '../store/agents';
import { memoriesForScope, memoryBlock } from '../store/memory';
import { documentAvailableToAgent } from '../store/documents';
import {
  listVoices,
  speakText,
  stopSpeaking,
  type VoiceInfo,
} from '../llama/voice';
import { buildContextMeter } from '../store/contextMeter';
import { CHAT_MODES, resolveMode } from '../agent/modes';
import {
  collectCandidates,
  diagnose,
  type DoctorFinding,
} from '../llama/doctor';
import {
  appendBenchmark,
  clearBenchmarks,
  loadBenchmarks,
  type BenchmarkResult,
} from '../store/benchmarks';
import { AgentSettings } from './AgentSettings';
import {
  APP_PACKAGE,
  APP_VERSION,
  APP_VERSION_CODE,
  getAppInfo,
  type AppInfo,
} from '../llama/appInfo';
import { SettingsHome } from './SettingsHome';
import { SettingsSections } from './SettingsSections';
import {
  AdvancedSettings,
  BackupSettings,
  DownloadSettings,
  PrivacySettings,
  StorageSettings,
} from './SettingsDataTools';
import {
  SETTINGS_CATEGORY_TITLES,
  type SettingsCategory,
} from './settingsCategories';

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
  const textScale = theme.textScale ?? 1;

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
        <Text
          style={[
            styles.rowTitle,
            {
              color: theme.ink,
              fontSize: 17 * textScale,
              lineHeight: 22 * textScale,
            },
          ]}
        >
          {title}
        </Text>
        {detail ? (
          <Text
            style={[
              styles.rowDetail,
              {
                color: theme.inkFaint,
                fontSize: 13 * textScale,
                lineHeight: 17 * textScale,
              },
            ]}
          >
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
  onOpenModels,
  onBack,
  category,
  onOpenCategory,
  initialFocus,
}: {
  /** Opens the cloud model providers. */
  onOpenCloud?: () => void;
  /** Opens Model Hub (used by Model Doctor recovery actions). */
  onOpenModels?: () => void;
  onBack?: () => void;
  /** The visible category. Omit for standalone, internal navigation. */
  category?: SettingsCategory;
  onOpenCategory?: (category: SettingsCategory) => void;
  /** @deprecated Use category; retained for existing callers. */
  initialFocus?: 'persona' | 'agents';
}) {
  const theme = useTheme();
  const { settings } = useApp();
  const [internalCategory, setInternalCategory] = useState<SettingsCategory>(
    category ?? initialFocus ?? 'home',
  );
  const activeCategory = category ?? internalCategory;
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const transition = useRef(new Animated.Value(1)).current;
  // null means the platform preference has not arrived yet. Do not start
  // an animation until we know whether reduced motion was requested.
  const reduceMotion = useRef<boolean | null>(null);

  const navigate = useCallback(
    (next: SettingsCategory) => {
      setInternalCategory(next);
      onOpenCategory?.(next);
    },
    [onOpenCategory],
  );

  const goBack = useCallback(() => {
    // A parent navigation stack owns Back when one is supplied. Standalone
    // Settings screens retain their old category-to-index behavior.
    if (activeCategory !== 'home' && !onBack) {
      navigate('home');
      return;
    }
    onBack?.();
  }, [activeCategory, navigate, onBack]);

  useEffect(() => {
    let alive = true;
    getAppInfo().then(info => {
      if (alive) setAppInfo(info);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const applyPreference = (value: boolean) => {
      if (!alive) return;
      reduceMotion.current = value;
      if (value) {
        transition.stopAnimation();
        transition.setValue(1);
      }
    };
    AccessibilityInfo.isReduceMotionEnabled().then(applyPreference);
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      applyPreference,
    );
    return () => {
      alive = false;
      subscription?.remove();
    };
  }, [transition]);

  useEffect(() => {
    transition.stopAnimation();
    if (
      settings.reduceMotion ||
      settings.lowPerformance ||
      reduceMotion.current !== false
    ) {
      transition.setValue(1);
      return;
    }
    transition.setValue(0);
    const animation = Animated.timing(transition, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [
    activeCategory,
    transition,
    settings.reduceMotion,
    settings.lowPerformance,
  ]);

  const {
    updateSettings,
    device,
    releaseModel,
    engineStatus,
    cloudProviders,
    selectedModel,
    ensureModelLoaded,
    activeAgent,
    conversationNeedsReassignment,
    memories,
    turnMemories,
    addMemoryAction,
    deleteMemoryAction,
    clearMemoriesAction,
    conversations,
    activeConversationId,
    documents,
    activeDocument,
    addDocumentAction,
    deleteDocumentAction,
    setPendingQuote,
  } = useApp();

  // ── voice (V2 section 20) ──────────────────────────────────────
  const [voiceList, setVoiceList] = useState<VoiceInfo[] | null>(null);
  const [voiceTesting, setVoiceTesting] = useState(false);

  useEffect(() => {
    let alive = true;
    listVoices().then(v => {
      if (alive) setVoiceList(v);
    });
    return () => {
      alive = false;
    };
  }, []);

  const toggleVoiceTest = async () => {
    if (voiceTesting) {
      await stopSpeaking();
      setVoiceTesting(false);
      return;
    }
    try {
      await speakText('Hello, this is Evorez Ai reading aloud.', {
        rate: settings.ttsRate,
        voiceId: settings.ttsVoiceId,
      });
      setVoiceTesting(true);
    } catch {
      setVoiceTesting(false);
    }
  };

  // ── knowledge library (V2 section 19) ──────────────────────────
  const [docBusy, setDocBusy] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docQuery, setDocQuery] = useState('');

  const addDocumentFromPicker = useCallback(async () => {
    setDocBusy(true);
    setDocError(null);
    try {
      const [file] = await pick({
        type: ['*/*'],
        mode: 'import',
        allowMultiSelection: false,
      });
      const copies = await keepLocalCopy({
        files: [{ uri: file.uri, fileName: file.name ?? 'document.txt' }],
        destination: 'documentDirectory',
      });
      const copy = copies[0];
      if (copy.status !== 'success') {
        setDocError(copy.copyError ?? 'Could not copy that file.');
        return;
      }
      const raw = await fs.readFile(copy.localUri, 'utf8');
      const result = ingestDocument(
        file.name ?? 'document.txt',
        raw,
        file.type ?? undefined,
      );
      if (!result.ok) {
        setDocError(result.reason);
        return;
      }
      const added = addDocumentAction({
        id: `doc_${Date.now().toString(36)}`,
        name: result.name,
        createdAt: Date.now(),
        textLength: result.textLength,
        chunks: result.chunks,
        agentId: activeAgent?.id ?? null,
      });
      if (!added.ok) setDocError(added.reason ?? 'Could not add it.');
    } catch (err) {
      // Picker cancellation is not an error worth shouting about.
      const message = err instanceof Error ? err.message : '';
      if (!/cancel/i.test(message)) {
        setDocError(
          message ? `Could not read that file: ${message}` : 'Could not read that file.',
        );
      }
    } finally {
      setDocBusy(false);
    }
  }, [addDocumentAction, activeAgent]);

  const visibleDocuments = conversationNeedsReassignment
    ? []
    : documents.filter(document =>
        documentAvailableToAgent(document, activeAgent?.id ?? null),
      );
  const docHits = activeDocument
    ? searchChunks(activeDocument.chunks, docQuery, 5)
    : [];

  const quoteDocChunk = (chunkIndex: number) => {
    if (!activeDocument) return;
    const chunk = activeDocument.chunks.find(c => c.index === chunkIndex);
    if (!chunk) return;
    setPendingQuote({
      sourceMessageId: `doc:${activeDocument.id}:${chunk.index}`,
      sourceRole: 'assistant',
      authorLabel: activeDocument.name,
      excerpt: chunk.text,
      kind: 'message',
      sourceConversationId: `document:${activeDocument.id}`,
    });
  };

  // ── personal memory (V2 section 18) ────────────────────────────
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoryScope, setMemoryScope] = useState<'global' | 'project' | 'agent'>(
    'global',
  );
  const [memoryQuery, setMemoryQuery] = useState('');
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const activeConversation =
    conversations.find(c => c.id === activeConversationId) ?? null;
  const scopedMemories = conversationNeedsReassignment
    ? []
    : memoriesForScope(memories, {
        projectId: activeConversation?.projectId,
        agentId: activeAgent?.id,
        agentOnly: activeAgent?.isolateMemory ?? false,
      });
  const visibleMemories = scopedMemories.filter(
    m =>
      !memoryQuery.trim() ||
      m.text.toLowerCase().includes(memoryQuery.trim().toLowerCase()),
  );
  const sentMemoryIds = new Set(turnMemories.map(m => m.id));
  const confirmClearMemories = () => {
    Alert.alert(
      'Forget every memory?',
      'This deletes memories for all agents and projects. Conversations and attachments are not touched.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Forget everything',
          style: 'destructive',
          onPress: () => clearMemoriesAction(),
        },
      ],
    );
  };

  // Context meter (V2 section 18): character-based estimates for
  // the active chat — labelled estimates, never token counts.
  const contextMeter = (() => {
    const withAgent = applyAgent(settings, activeAgent);
    const memBlock = settings.memoryEnabled
      ? memoryBlock(turnMemories)
      : null;
    const systemChars =
      withAgent.systemPrompt.length + (memBlock ? memBlock.length + 2 : 0);
    const historyChars = (activeConversation?.messages ?? []).reduce(
      (acc, m) => acc + m.content.length,
      0,
    );
    return buildContextMeter({
      systemPromptChars: systemChars,
      historyChars,
      contextSize: settings.contextSize,
    });
  })();

  // ── Model Doctor (V2 section 09) ───────────────────────────────
  // Explicitly run: it stats model files, which is real work.
  const [doctorFindings, setDoctorFindings] = useState<DoctorFinding[] | null>(
    null,
  );
  const [doctorRunning, setDoctorRunning] = useState(false);

  const runDoctor = useCallback(async () => {
    setDoctorRunning(true);
    try {
      const entries = [
        ...CATALOG,
        ...(settings.customModels ?? []),
        ...(selectedModel ? [selectedModel] : []),
      ];
      const candidates = await collectCandidates(entries);
      setDoctorFindings(
        diagnose({
          candidates,
          downloadedCount: candidates.filter(c => c.actualBytes != null)
            .length,
          usableRamMb: device?.usableRamMb ?? 0,
          contextSize: settings.contextSize,
          lastLoadError:
            engineStatus.state === 'error' ? engineStatus.message : null,
          selectedModelName: selectedModel?.name ?? null,
          cloudKeyMissingFor:
            selectedModel?.cloud &&
            !cloudProviders[selectedModel.cloud.providerId]?.apiKey
              ? selectedModel.name
              : null,
        }),
      );
    } finally {
      setDoctorRunning(false);
    }
  }, [
    settings.customModels,
    settings.contextSize,
    selectedModel,
    device,
    engineStatus,
    cloudProviders,
  ]);

  const runDoctorAction = (finding: DoctorFinding) => {
    switch (finding.action?.kind) {
      case 'open-models':
        onOpenModels?.();
        break;
      case 'open-cloud':
        onOpenCloud?.();
        break;
      case 'lower-context':
        updateSettings({ contextSize: 2048, perfProfile: 'custom' });
        break;
      case 'retry-load':
        if (selectedModel && !selectedModel.cloud) {
          void ensureModelLoaded(selectedModel);
        }
        break;
      default:
        break;
    }
  };

  // ── benchmark (V2 section 08) ──────────────────────────────────
  // Opt-in, bounded, local-only, never automatic. Results keep
  // their conditions; thermal/battery stay unknown on this stack.
  const [benchRuns, setBenchRuns] = useState<1 | 3 | 5>(3);
  const [benchBusy, setBenchBusy] = useState(false);
  const [benchProgress, setBenchProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [benchError, setBenchError] = useState<string | null>(null);
  const [benchResults, setBenchResults] = useState<BenchmarkResult[]>([]);

  const refreshBenchmarks = useCallback(async () => {
    if (!selectedModel) {
      setBenchResults([]);
      return;
    }
    const all = await loadBenchmarks();
    setBenchResults(all[selectedModel.id] ?? []);
  }, [selectedModel]);

  useEffect(() => {
    void refreshBenchmarks();
  }, [refreshBenchmarks]);

  const benchReady =
    !!selectedModel &&
    !selectedModel.cloud &&
    engineStatus.state === 'ready';

  const startBenchmark = async () => {
    if (!selectedModel || benchBusy) return;
    setBenchBusy(true);
    setBenchError(null);
    setBenchProgress({ done: 0, total: benchRuns });
    try {
      const result = await runBenchmark(
        {
          modelId: selectedModel.id,
          threads: settings.threads,
          contextSize: settings.contextSize,
          profile: settings.perfProfile,
          cores: device?.cores ?? 0,
          ramMb: device?.totalRamMb ?? 0,
        },
        benchRuns,
        setBenchProgress,
      );
      await appendBenchmark(result);
      await refreshBenchmarks();
    } catch (err) {
      setBenchError(
        err instanceof Error ? err.message : 'The benchmark failed.',
      );
    } finally {
      setBenchBusy(false);
      setBenchProgress(null);
    }
  };

  const themes: Array<{ key: ThemePreference; label: string; hint: string }> = [
    { key: 'system', label: 'System', hint: 'Follow the device appearance' },
    { key: 'light', label: 'Light', hint: 'Use the light appearance' },
    { key: 'dark', label: 'Dark', hint: 'Use the dark appearance' },
  ];

  const providerCount = Object.values(cloudProviders ?? {}).filter(p =>
    p.apiKey?.trim(),
  ).length;
  const textScale = theme.textScale ?? 1;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <Animated.View
        style={[
          styles.transition,
          {
            opacity: transition,
            transform: [
              {
                translateY: transition.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0],
                }),
              },
            ],
          },
        ]}
      >
        <EvorezHeader
          title={SETTINGS_CATEGORY_TITLES[activeCategory]}
          onBack={activeCategory === 'home' ? onBack : goBack}
          backLabel={activeCategory === 'home' ? 'Back to chat' : 'Back to Settings'}
          layout={activeCategory === 'home' ? 'stacked' : 'inline'}
          backCircle
        />
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {activeCategory === 'home' ? (
            <SettingsHome
              onOpenCategory={navigate}
              onOpenModels={onOpenModels}
              onOpenCloud={onOpenCloud}
            />
          ) : null}
          {activeCategory !== 'home' ? (
            <SettingsSections category={activeCategory}>
        <AdvancedSettings
          settingsRoute="app"
          onOpenCategory={navigate}
        />
        <BackupSettings settingsRoute="backup" />
        <StorageSettings
          settingsRoute="storage"
          onOpenModels={onOpenModels}
        />
        <PrivacySettings settingsRoute="privacy" />
        <DownloadSettings settingsRoute="downloads" />

        <ListSection header="Appearance">
          {themes.map((item, index) => (
            <ListRow
              key={item.key}
              title={item.label}
              detail={item.hint}
              value={settings.theme === item.key ? 'Selected' : undefined}
              onPress={() => updateSettings({ theme: item.key })}
              last={index === themes.length - 1}
            />
          ))}
          <View style={styles.appearanceBlock}>
            <Text
              style={[
                styles.appearanceLabel,
                {
                  color: theme.ink,
                  fontSize: 16 * textScale,
                  lineHeight: 21 * textScale,
                },
              ]}
            >
              Accent color
            </Text>
            <IOSSegmented
              value={settings.accentColor}
              options={[
                { key: 'indigo', label: 'Indigo' },
                { key: 'blue', label: 'Blue' },
                { key: 'violet', label: 'Violet' },
                { key: 'green', label: 'Green' },
              ]}
              onChange={value => void updateSettings({ accentColor: value })}
            />
          </View>
          <View style={styles.appearanceBlock}>
            <Text
              style={[
                styles.appearanceLabel,
                {
                  color: theme.ink,
                  fontSize: 16 * textScale,
                  lineHeight: 21 * textScale,
                },
              ]}
            >
              Text size
            </Text>
            <IOSSegmented
              value={settings.fontScale}
              options={[
                { key: 'default', label: 'Default' },
                { key: 'large', label: 'Large' },
                { key: 'extra-large', label: 'Extra large' },
              ]}
              onChange={value => void updateSettings({ fontScale: value })}
            />
          </View>
          <SwitchRow
            title="Reduce motion"
            detail="Use the device preference and skip non-essential transitions."
            value={settings.reduceMotion}
            onValueChange={value => void updateSettings({ reduceMotion: value })}
          />
          <SwitchRow
            title="Opaque low-performance mode"
            detail="Keep floating chrome opaque and reduce visual effects."
            value={settings.lowPerformance}
            onValueChange={value => void updateSettings({ lowPerformance: value })}
          />
          <SwitchRow
            title="Glass material"
            detail="Use translucent floating chrome; content cards stay solid."
            value={settings.material === 'glass'}
            onValueChange={value =>
              void updateSettings({ material: value ? 'glass' : 'solid' })
            }
            last
          />
        </ListSection>

        <ListSection header="Cloud models">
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
          />
        </ListSection>

        <ListSection header="Persona">
          <View style={styles.personaHead}>
            <View style={[styles.switchIcon, { backgroundColor: '#5E5CE6' }]}>
              <Icon name="person" size={16} color="#FFFFFF" />
            </View>
            <Text style={[styles.personaLabel, { color: theme.ink }]}>
              System instructions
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
            placeholder="System instructions"
            placeholderTextColor={theme.inkFaint}
            accessibilityLabel="System prompt"
          />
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
          />
          <IOSSlider
            label="Top-p"
            value={settings.topP}
            min={0}
            max={1}
            step={0.05}
            format={v => v.toFixed(2)}
            onChange={v => updateSettings({ topP: v })}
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
          />
        </ListSection>

        <ListSection header="Performance">
          <View
            style={styles.profileRow}
            accessibilityRole="radiogroup"
            accessibilityLabel="Performance profile"
          >
            {PERF_PROFILES.map(profile => {
              const selected = settings.perfProfile === profile.id;
              return (
                <Pressable
                  key={profile.id}
                  onPress={() =>
                    updateSettings({
                      ...applyProfile(
                        profile.id,
                        device?.cores,
                        device?.usableRamMb,
                      ),
                      perfProfile: profile.id,
                    })
                  }
                  accessibilityRole="radio"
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
          </View>
          {settings.perfProfile === 'custom' ? (
            <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
              Custom — your manual values are preserved.
            </Text>
          ) : null}
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            Profiles change the next local model load; active generation and
            cloud spending stay unchanged.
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
          />
          <IOSSlider
            label="GPU layers (iOS only)"
            value={settings.gpuLayers}
            min={0}
            max={99}
            step={1}
            format={v => (v === 99 ? 'All' : String(v))}
            onChange={v => updateSettings({ gpuLayers: v })}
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

        <ListSection header="Benchmark">
          <View style={styles.profileRow}>
            {([1, 3, 5] as const).map(n => {
              const selected = benchRuns === n;
              return (
                <Pressable
                  key={n}
                  onPress={() => setBenchRuns(n)}
                  disabled={benchBusy}
                  accessibilityRole="button"
                  accessibilityLabel={`${n} benchmark run${n === 1 ? '' : 's'}`}
                  accessibilityState={{ selected, disabled: benchBusy }}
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
                    {n} run{n === 1 ? '' : 's'}
                  </Text>
                </Pressable>
              );
            })}
            {benchBusy ? (
              <Pressable
                onPress={() => cancelBenchmark()}
                accessibilityRole="button"
                accessibilityLabel="Cancel benchmark"
                style={[
                  styles.profileChip,
                  { borderColor: theme.danger, backgroundColor: theme.surface },
                ]}
              >
                <Text style={[styles.profileChipText, { color: theme.danger }]}>
                  Cancel
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void startBenchmark()}
                disabled={!benchReady}
                accessibilityRole="button"
                accessibilityLabel="Run benchmark"
                accessibilityState={{ disabled: !benchReady }}
                style={[
                  styles.profileChip,
                  {
                    borderColor: theme.border,
                    backgroundColor: benchReady
                      ? theme.accentWash
                      : theme.surface,
                    opacity: benchReady ? 1 : 0.5,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.profileChipText,
                    { color: benchReady ? theme.accent : theme.inkFaint },
                  ]}
                >
                  Run benchmark
                </Text>
              </Pressable>
            )}
          </View>
          {benchBusy && benchProgress ? (
            <Text style={[styles.profileBlurb, { color: theme.inkSoft }]}>
              Running… {benchProgress.done} of {benchProgress.total} runs
              done
            </Text>
          ) : null}
          {benchError ? (
            <Text style={[styles.profileBlurb, { color: theme.danger }]}>
              {benchError}
            </Text>
          ) : null}
          {benchResults.map((r, i) => (
            <ListRow
              key={r.id}
              title={`${r.medianTps.toFixed(1)} tok/s median`}
              detail={`${r.runs.length} run${r.runs.length === 1 ? '' : 's'} · best ${r.bestTps.toFixed(1)} · ${r.profile} · ${r.threads} threads · ${r.contextSize} ctx · ${new Date(r.at).toLocaleDateString()}${r.cancelled ? ' · cancelled' : ''}`}
              value={new Date(r.at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
              last={i === benchResults.length - 1}
            />
          ))}
          {benchResults.length > 0 && selectedModel ? (
            <ListRow
              title="Reset benchmark results"
              detail={`Deletes stored results for ${selectedModel.name}. Models and chats are not touched.`}
              destructive
              last
              onPress={() => {
                void clearBenchmarks(selectedModel.id).then(() =>
                  setBenchResults([]),
                );
              }}
            />
          ) : null}
        </ListSection>

        <ListSection header="Model Doctor">
          <View style={styles.profileRow}>
            <Pressable
              onPress={() => void runDoctor()}
              disabled={doctorRunning}
              accessibilityRole="button"
              accessibilityLabel="Run model doctor checks"
              accessibilityState={{ disabled: doctorRunning }}
              style={[
                styles.profileChip,
                {
                  borderColor: theme.border,
                  backgroundColor: theme.accentWash,
                  opacity: doctorRunning ? 0.5 : 1,
                },
              ]}
            >
              <Text style={[styles.profileChipText, { color: theme.accent }]}>
                {doctorRunning ? 'Checking…' : 'Run checks'}
              </Text>
            </Pressable>
          </View>
          {doctorFindings?.map((finding, i) => (
            <ListRow
              key={finding.id}
              title={finding.title}
              detail={finding.detail}
              value={
                finding.severity === 'ok'
                  ? 'OK'
                  : finding.severity === 'error'
                    ? 'Problem'
                    : finding.severity === 'warning'
                      ? 'Check'
                      : 'Info'
              }
              last={i === doctorFindings.length - 1 && !finding.action}
            >
              {finding.action ? (
                <Pressable
                  onPress={() => runDoctorAction(finding)}
                  accessibilityRole="button"
                  accessibilityLabel={`${finding.action.label} — ${finding.title}`}
                  style={[
                    styles.profileChip,
                    {
                      borderColor: theme.border,
                      backgroundColor: theme.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.profileChipText,
                      { color: theme.accent },
                    ]}
                  >
                    {finding.action.label}
                  </Text>
                </Pressable>
              ) : null}
            </ListRow>
          ))}
        </ListSection>

        <ListSection header="Agent mode">
          <View style={styles.profileRow}>
            {CHAT_MODES.map(m => {
              const selected = resolveMode(settings) === m.mode;
              return (
                <Pressable
                  key={m.mode}
                  onPress={() =>
                    updateSettings({
                      chatMode: m.mode,
                      agentMode: m.tools,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${m.label} mode`}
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
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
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
            detail="In Chat mode, asks reasoning-capable models to show reasoning. Think mode always does. Costs extra tokens"
            value={settings.enableThinking}
            onValueChange={v => updateSettings({ enableThinking: v })}
            icon="sparkle"
            iconColor="#FF375F"
            last
          />
        </ListSection>

        <AgentSettings />

        <ListSection header="Voice">
          <View style={styles.profileRow}>
            {(
              [
                ['en-IN', 'English (India)'],
                ['hi-IN', 'हिन्दी'],
                ['en-US', 'English (US)'],
              ] as Array<[string, string]>
            ).map(([locale, label]) => {
              const selected = settings.voiceLocale === locale;
              return (
                <Pressable
                  key={locale}
                  onPress={() => updateSettings({ voiceLocale: locale })}
                  accessibilityRole="button"
                  accessibilityLabel={`${label} voice language`}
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
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <IOSSlider
            label="Reading speed"
            value={settings.ttsRate}
            min={0.5}
            max={2}
            step={0.1}
            format={v => `${v.toFixed(1)}×`}
            onChange={v => updateSettings({ ttsRate: v })}
          />
          {voiceList == null ? (
            <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
              Looking for voices on this device…
            </Text>
          ) : voiceList.length === 0 ? (
            <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
              No TTS voices were reported by this device, so read-aloud
              may not work. Dictation is separate (system recogniser).
            </Text>
          ) : (
            voiceList.slice(0, 8).map((v, i) => (
              <ListRow
                key={v.id}
                title={v.name}
                detail={v.language}
                value={
                  settings.ttsVoiceId === v.id
                    ? 'Chosen'
                    : settings.ttsVoiceId == null && i === 0
                      ? 'Default'
                      : undefined
                }
                last={i === Math.min(voiceList.length, 8) - 1}
                onPress={() =>
                  updateSettings({
                    ttsVoiceId: settings.ttsVoiceId === v.id ? null : v.id,
                  })
                }
              />
            ))
          )}
          <View style={styles.profileRow}>
            <Pressable
              onPress={() => void toggleVoiceTest()}
              accessibilityRole="button"
              accessibilityLabel={
                voiceTesting ? 'Stop voice test' : 'Test voice'
              }
              style={[
                styles.profileChip,
                {
                  borderColor: theme.border,
                  backgroundColor: theme.accentWash,
                },
              ]}
            >
              <Text
                style={[styles.profileChipText, { color: theme.accent }]}
              >
                {voiceTesting ? 'Stop test' : 'Test voice'}
              </Text>
            </Pressable>
          </View>
        </ListSection>

        <ListSection header="Knowledge">
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            {conversationNeedsReassignment
              ? 'Reassign this chat before using agent-scoped knowledge.'
              : activeAgent
                ? `New documents are scoped to ${activeAgent.name} and are not shared with other agents.`
                : 'New documents are shared with unbound chats only.'}
          </Text>
          <View style={styles.profileRow}>
            <Pressable
              onPress={() => void addDocumentFromPicker()}
              disabled={docBusy}
              accessibilityRole="button"
              accessibilityLabel="Add a document"
              accessibilityState={{ disabled: docBusy }}
              style={[
                styles.profileChip,
                {
                  borderColor: theme.border,
                  backgroundColor: theme.accentWash,
                  opacity: docBusy ? 0.5 : 1,
                },
              ]}
            >
              <Text
                style={[styles.profileChipText, { color: theme.accent }]}
              >
                {docBusy ? 'Adding…' : 'Add document'}
              </Text>
            </Pressable>
          </View>
          {docError ? (
            <Text style={[styles.profileBlurb, { color: theme.danger }]}>
              {docError}
            </Text>
          ) : null}
          {visibleDocuments.map((doc, i) => {
            const isActive = activeDocument?.id === doc.id;
            return (
              <ListRow
                key={doc.id}
                title={doc.name}
                detail={`${doc.chunks.length} passages · ${(
                  doc.textLength / 1000
                ).toFixed(1)}k chars`}
                value={isActive ? 'Asking' : undefined}
                last={i === visibleDocuments.length - 1}
              >
                <View style={styles.agentButtons}>
                  <Pressable
                    onPress={() =>
                      updateSettings({
                        activeDocumentId: isActive ? null : doc.id,
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={
                      isActive
                        ? `Stop asking ${doc.name}`
                        : `Ask ${doc.name}`
                    }
                    style={[
                      styles.profileChip,
                      {
                        borderColor: theme.border,
                        backgroundColor: isActive
                          ? theme.accentWash
                          : theme.surface,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.profileChipText,
                        { color: isActive ? theme.accent : theme.ink },
                      ]}
                    >
                      {isActive ? 'Asking — tap to stop' : 'Ask'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => deleteDocumentAction(doc.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${doc.name}`}
                    style={[
                      styles.profileChip,
                      {
                        borderColor: theme.danger,
                        backgroundColor: theme.surface,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.profileChipText,
                        { color: theme.danger },
                      ]}
                    >
                      Delete
                    </Text>
                  </Pressable>
                </View>
              </ListRow>
            );
          })}
          {visibleDocuments.length === 0 ? (
            <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
              No documents yet. Add a .txt, .md, .json, .csv or .html
              file to ask questions about it offline.
            </Text>
          ) : null}
          {activeDocument ? (
            <View style={styles.agentEditor}>
              <TextInput
                value={docQuery}
                onChangeText={setDocQuery}
                placeholder={`Search “${activeDocument.name}”`}
                placeholderTextColor={theme.inkFaint}
                accessibilityLabel="Search the active document"
                autoCorrect={false}
                style={[
                  styles.agentInput,
                  { color: theme.ink, borderColor: theme.border },
                ]}
              />
              <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
                {docQuery.trim()
                  ? docHits.length === 0
                    ? 'No passages match — try different words.'
                    : `${docHits.length} passage${docHits.length === 1 ? '' : 's'} matched. Quote one into your next message.`
                  : 'Type to find passages you can quote.'}
              </Text>
              {docHits.map(hit => (
                <ListRow
                  key={hit.index}
                  title={`Passage ${hit.index + 1}`}
                  detail={hit.text.slice(0, 140)}
                >
                  <View style={styles.agentButtons}>
                    <Pressable
                      onPress={() => quoteDocChunk(hit.index)}
                      accessibilityRole="button"
                      accessibilityLabel={`Quote passage ${hit.index + 1} from ${activeDocument.name}`}
                      style={[
                        styles.profileChip,
                        {
                          borderColor: theme.border,
                          backgroundColor: theme.surface,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.profileChipText,
                          { color: theme.accent },
                        ]}
                      >
                        Quote
                      </Text>
                    </Pressable>
                  </View>
                </ListRow>
              ))}
            </View>
          ) : null}
        </ListSection>

        <ListSection header="Personal memory">
          <SwitchRow
            title="Remember things"
            detail={
              settings.memoryEnabled
                ? 'On: in-scope memories join every chat’s instructions. Secrets are refused.'
                : 'Off: nothing is remembered, and stored memories are never sent.'
            }
            value={settings.memoryEnabled}
            onValueChange={v => updateSettings({ memoryEnabled: v })}
            icon="heart"
            iconColor="#FF375F"
          />
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            {memories.length} memor
            {memories.length === 1 ? 'y' : 'ies'} stored ·{' '}
            {turnMemories.length} sent with chats right now
            {settings.memoryEnabled ? '' : ' (memory is off)'}.
          </Text>
          <View style={styles.agentEditor}>
            <TextInput
              value={memoryDraft}
              onChangeText={t => {
                setMemoryDraft(t);
                setMemoryError(null);
              }}
              placeholder="Remember that…"
              placeholderTextColor={theme.inkFaint}
              accessibilityLabel="Memory to add"
              autoCorrect={false}
              style={[
                styles.agentInput,
                { color: theme.ink, borderColor: theme.border },
              ]}
            />
            <View style={styles.profileRow}>
              {(
                [
                  ['global', 'Global'],
                  ...(activeConversation?.projectId
                    ? [['project', 'This project'] as const]
                    : []),
                  ...(activeAgent
                    ? [['agent', 'Active agent'] as const]
                    : []),
                ] as Array<['global' | 'project' | 'agent', string]>
              ).map(([scope, label]) => {
                const selected = memoryScope === scope;
                return (
                  <Pressable
                    key={scope}
                    onPress={() => setMemoryScope(scope)}
                    accessibilityRole="button"
                    accessibilityLabel={`${label} memory scope`}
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
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => {
                  const scopeId =
                    memoryScope === 'project'
                      ? activeConversation?.projectId
                      : memoryScope === 'agent'
                        ? activeAgent?.id
                        : undefined;
                  if (memoryScope === 'agent' && !activeAgent) {
                    setMemoryError(
                      'Choose an available agent before adding agent-scoped memory.',
                    );
                    return;
                  }
                  const result = addMemoryAction(
                    memoryDraft,
                    memoryScope,
                    scopeId,
                  );
                  if (result.ok) {
                    setMemoryDraft('');
                  } else {
                    setMemoryError(result.reason ?? 'Could not add memory.');
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel="Add memory"
                style={[
                  styles.profileChip,
                  {
                    borderColor: theme.border,
                    backgroundColor: theme.accentWash,
                  },
                ]}
              >
                <Text
                  style={[styles.profileChipText, { color: theme.accent }]}
                >
                  Remember
                </Text>
              </Pressable>
            </View>
            {memoryError ? (
              <Text style={[styles.profileBlurb, { color: theme.danger }]}>
                {memoryError}
              </Text>
            ) : null}
            {memories.length > 3 ? (
              <TextInput
                value={memoryQuery}
                onChangeText={setMemoryQuery}
                placeholder="Search memories"
                placeholderTextColor={theme.inkFaint}
                accessibilityLabel="Search memories"
                autoCorrect={false}
                style={[
                  styles.agentInput,
                  { color: theme.ink, borderColor: theme.border },
                ]}
              />
            ) : null}
          </View>
          {visibleMemories.map((m, i) => (
            <ListRow
              key={m.id}
              title={m.text}
              detail={
                m.scope === 'global'
                  ? 'Global'
                  : m.scope === 'project'
                    ? 'Project'
                    : 'Agent'
              }
              value={sentMemoryIds.has(m.id) ? 'Sent in chats' : undefined}
              last={i === visibleMemories.length - 1 && memories.length === 0}
            >
              <View style={styles.agentButtons}>
                <Pressable
                  onPress={() => deleteMemoryAction(m.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Forget memory: ${m.text}`}
                  style={[
                    styles.profileChip,
                    {
                      borderColor: theme.danger,
                      backgroundColor: theme.surface,
                    },
                  ]}
                >
                  <Text
                    style={[styles.profileChipText, { color: theme.danger }]}
                  >
                    Forget
                  </Text>
                </Pressable>
              </View>
            </ListRow>
          ))}
          {visibleMemories.length === 0 && memories.length > 0 ? (
            <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
              {memoryQuery.trim()
                ? `No memories match “${memoryQuery.trim()}”.`
                : 'No memories are available in this chat’s scope.'}
            </Text>
          ) : null}
          {memories.length > 0 ? (
            <ListRow
              title="Forget everything"
              detail="Deletes every stored memory across all agents and projects. Chats are not touched."
              destructive
              last
              onPress={confirmClearMemories}
            />
          ) : null}
        </ListSection>

        <ListSection header="Context">
          {contextMeter.segments.map((seg, i) => (
            <ListRow
              key={seg.label}
              title={seg.label}
              value={`${seg.chars.toLocaleString()} chars`}
              last={i === contextMeter.segments.length - 1}
            />
          ))}
          <ListRow
            title="Estimated window use"
            detail={
              contextMeter.usedPercent == null
                ? 'Context size unknown.'
                : `About ${contextMeter.usedPercent}% of the ${settings.contextSize.toLocaleString()}-token context (rough estimate).`
            }
            value={`${contextMeter.totalChars.toLocaleString()} chars`}
            last
          />
        </ListSection>

        <ListSection header="Model memory">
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

        <ListSection header="About">
          <ListRow
            title="Version"
            value={appInfo?.versionName ?? APP_VERSION}
          />
          <ListRow
            title="Build"
            value={String(appInfo?.versionCode ?? APP_VERSION_CODE)}
          />
          <ListRow
            title="Package"
            detail={
              appInfo?.source === 'device'
                ? 'Installed Android package'
                : 'Source metadata'
            }
            value={appInfo?.packageName ?? APP_PACKAGE}
            last
          />
        </ListSection>
            </SettingsSections>
          ) : null}
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  transition: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

  appearanceBlock: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  appearanceLabel: {
    fontSize: 16,
    lineHeight: 21,
    paddingHorizontal: spacing.sm,
  },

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

  agentButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  agentEditor: { marginTop: spacing.sm, gap: spacing.xs },
  agentFieldLabel: { fontSize: 11.5, fontWeight: '600' },
  agentInput: {
    borderWidth: 1,
    borderRadius: radius.md ?? 10,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    fontSize: 13.5,
  },
  agentInputMulti: { minHeight: 64, textAlignVertical: 'top' },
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
