import React, { useCallback, useEffect, useState } from 'react';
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
import { formatBytes, radius, spacing } from '../theme';
import type { MaterialPreference, ThemePreference } from '../store/settings';
import { LargeTitle } from '../components/NavBar';
import { ListRow, ListSection } from '../components/ListSection';
import {
  matchingSettingSections,
  sectionVisibleForQuery,
} from './settingsSearch';
import { IOSSegmented } from '../components/IOSSegmented';
import { IOSSlider } from '../components/IOSSlider';
import { IOSSwitch } from '../components/IOSSwitch';
import { Icon, type IconName } from '../components/Icon';
import { PERF_PROFILES, applyProfile } from '../llama/perfProfiles';
import {
  SAMPLING_PRESETS,
  detectPreset,
  presetByName,
} from '../store/presets';
import { buildStorageReport, type StorageReport } from '../llama/storageReport';
import {
  buildReadinessReport,
  type ReadinessReport,
} from '../llama/offlineReadiness';
import {
  applyBackupData,
  buildBackup,
  decryptBackupData,
  summarizeBackupData,
  type BackupData,
  type BackupSummary,
} from '../llama/backup';
import { EXPORTS_DIR } from '../store/exportChat';
import {
  biometricAvailability,
  type BiometricAvailability,
} from '../llama/biometrics';
import {
  exportTemplates,
  sortTemplates,
  templateVariables,
} from '../store/templates';
import { cancelBenchmark, runBenchmark } from '../llama/benchmark';
import { CATALOG } from '../llama/catalog';
import { pick, keepLocalCopy } from '@react-native-documents/picker';
import * as fs from '../llama/fs';
import {
  ingestDocument,
  searchChunks,
} from '../llama/docIngest';
import { applyAgent } from '../store/agents';
import { memoryBlock } from '../store/memory';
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

function ReadinessRow({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.templateRow}>
      <View style={styles.templateTexts}>
        <Text style={[styles.templateName, { color: theme.ink }]}>{title}</Text>
        <Text style={[styles.hint, { color: theme.inkFaint }]}>{detail}</Text>
      </View>
    </View>
  );
}

function StopSequencesEditor({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const theme = useTheme();
  const [draft, setDraft] = React.useState('');
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    if (value.includes(text)) return;
    onChange([...value, text]);
    setDraft('');
  };
  return (
    <View style={styles.stopEditor}>
      <Text style={[styles.rowDetail, { color: theme.inkSoft }]}>
        Stop sequences — generation ends when the model produces one of
        these too (after its built-in end tokens). Leave empty for the
        defaults.
      </Text>
      {value.map(seq => (
        <View key={seq} style={styles.stopRow}>
          <Text style={[styles.stopText, { color: theme.ink }]} numberOfLines={1}>
            {seq}
          </Text>
          <Pressable
            onPress={() => onChange(value.filter(x => x !== seq))}
            accessibilityRole="button"
            accessibilityLabel={`Remove stop sequence ${seq}`}
            hitSlop={8}
          >
            <Text style={[styles.stopRemove, { color: theme.danger }]}>
              Remove
            </Text>
          </Pressable>
        </View>
      ))}
      <View style={styles.stopRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="e.g. ### ANSWER"
          placeholderTextColor={theme.inkFaint}
          accessibilityLabel="New stop sequence"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="done"
          onSubmitEditing={add}
          style={[
            styles.stopInput,
            { borderColor: theme.border, color: theme.ink, backgroundColor: theme.surface },
          ]}
        />
        <Pressable
          onPress={add}
          accessibilityRole="button"
          accessibilityLabel="Add stop sequence"
          hitSlop={8}
          style={[styles.stopAdd, { borderColor: theme.border }]}
        >
          <Text style={{ color: theme.accent, fontWeight: '700' }}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}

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
  onOpenModels,
}: {
  /** Opens the cloud model providers. */
  onOpenCloud?: () => void;
  /** Opens Model Hub (used by Model Doctor recovery actions). */
  onOpenModels?: () => void;
}) {
  const theme = useTheme();
  const {
    settings,
    updateSettings,
    modelOverrides,
    setModelOverride,
    device,
    releaseModel,
    engineStatus,
    cloudProviders,
    selectedModel,
    ensureModelLoaded,
    agents,
    activeAgent,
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
    templates,
    addTemplateAction,
    deleteTemplateAction,
    toggleTemplateFavoriteAction,
    importTemplatesAction,
    setPendingTemplateText,
    updateAgentAction,
    duplicateAgentAction,
    deleteAgentAction,
  } = useApp();

  // ── custom agents (V2 section 15) ──────────────────────────────
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [agentDraft, setAgentDraft] = useState<{
    name: string;
    personality: string;
    instructions: string;
    tempOn: boolean;
    temp: number;
  }>({ name: '', personality: '', instructions: '', tempOn: false, temp: 0.7 });

  const startEditingAgent = (id: string) => {
    const agent = agents.find(a => a.id === id);
    if (!agent) return;
    setEditingAgentId(id);
    setAgentDraft({
      name: agent.name,
      personality: agent.personality,
      instructions: agent.instructions,
      tempOn: agent.temperature != null,
      temp: agent.temperature ?? settings.temperature,
    });
  };

  // ── voice (V2 section 20) ──────────────────────────────────────
  const [voiceList, setVoiceList] = useState<VoiceInfo[] | null>(null);
  const [storageReport, setStorageReport] = useState<StorageReport | null>(
    null,
  );
  const [readiness, setReadiness] = useState<ReadinessReport | null>(null);
  const [checking, setChecking] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplImport, setTplImport] = useState('');
  const [tplNotice, setTplNotice] = useState<string | null>(null);
  const [settingsQuery, setSettingsQuery] = useState('');
  const [backupPw, setBackupPw] = useState('');
  const [backupText, setBackupText] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const [bioAvail, setBioAvail] = useState<BiometricAvailability | null>(null);
  const [backupPreview, setBackupPreview] = useState<{
    data: BackupData;
    summary: BackupSummary;
  } | null>(null);
  const [voiceTesting, setVoiceTesting] = useState(false);


  const refreshStorage = useCallback(async () => {
    const report = await buildStorageReport({
      conversations: conversations.length,
      messages: conversations.reduce((n, c) => n + c.messages.length, 0),
      documents: documents.length,
      memories: memories.length,
      templates: templates.length,
    });
    setStorageReport(report);
    return report;
  }, [conversations, documents, memories, templates]);

  useEffect(() => {
    void refreshStorage();
  }, [refreshStorage]);

  useEffect(() => {
    let alive = true;
    biometricAvailability().then(a => {
      if (alive) setBioAvail(a);
    });
    return () => {
      alive = false;
    };
  }, []);

  const handleExportBackup = useCallback(async () => {
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const text = await buildBackup(backupPw);
      try {
        await fs.mkdir(EXPORTS_DIR);
      } catch {
        // Exists already, on most platforms.
      }
      const d = new Date();
      const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
      const path = `${EXPORTS_DIR}/evorez-backup-${stamp}.evorezbackup`;
      await fs.writeFile(path, text);
      setBackupNotice({
        text: `Backup saved on this device: ${path}. It is encrypted — restoring needs this password.`,
        error: false,
      });
    } catch (err) {
      setBackupNotice({
        text: `Backup failed: ${(err as Error).message}`,
        error: true,
      });
    } finally {
      setBackupBusy(false);
    }
  }, [backupPw]);

  const handlePreviewBackup = useCallback(() => {
    setBackupNotice(null);
    setBackupPreview(null);
    try {
      const data = decryptBackupData(backupText, backupPw);
      const summary = summarizeBackupData(data);
      setBackupPreview({ data, summary });
      setBackupNotice({
        text:
          `Backup from ${new Date(summary.exportedAt).toLocaleString()}: ` +
          `${summary.conversations} chats, ${summary.documents} documents, ` +
          `${summary.memories} memories, ${summary.templates} templates, ` +
          `${summary.agents} agents` +
          (summary.hasSettings ? ', plus settings (cloud keys excluded)' : '') +
          '. Nothing has been restored yet.',
        error: false,
      });
    } catch (err) {
      setBackupNotice({
        text: `Could not read that backup: ${(err as Error).message}`,
        error: true,
      });
    }
  }, [backupText, backupPw]);

  const handleRestoreBackup = useCallback(async () => {
    if (!backupPreview) return;
    setBackupBusy(true);
    try {
      const summary = await applyBackupData(backupPreview.data);
      setBackupPreview(null);
      setBackupNotice({
        text:
          `Restored ${summary.conversations} chats and ${summary.documents} documents. ` +
          'Restart the app to load everything. Cloud API keys already on this phone were kept.',
        error: false,
      });
    } catch (err) {
      setBackupNotice({
        text: `Restore failed: ${(err as Error).message}`,
        error: true,
      });
    } finally {
      setBackupBusy(false);
    }
  }, [backupPreview]);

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
  }, [addDocumentAction]);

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
  const visibleMemories = memories.filter(
    m =>
      !memoryQuery.trim() ||
      m.text.toLowerCase().includes(memoryQuery.trim().toLowerCase()),
  );
  const sentMemoryIds = new Set(turnMemories.map(m => m.id));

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

  const saveAgentDraft = () => {
    if (!editingAgentId) return;
    updateAgentAction(editingAgentId, {
      name: agentDraft.name,
      personality: agentDraft.personality,
      instructions: agentDraft.instructions,
      temperature: agentDraft.tempOn ? agentDraft.temp : null,
    });
    setEditingAgentId(null);
  };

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

        <View
          style={[
            styles.settingsSearchBox,
            { borderColor: theme.border, backgroundColor: theme.surface },
          ]}
        >
          <Icon name="search" size={15} color={theme.inkSoft} />
          <TextInput
            value={settingsQuery}
            onChangeText={setSettingsQuery}
            placeholder="Search settings"
            placeholderTextColor={theme.inkFaint}
            accessibilityLabel="Search settings"
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={[styles.settingsSearchInput, { color: theme.ink }]}
          />
        </View>
        {settingsQuery.trim() &&
        matchingSettingSections(settingsQuery).length === 0 ? (
          <Text style={[styles.segmentCaption, { color: theme.inkSoft }]}>
            {`No settings match "${settingsQuery.trim()}". Clear the search to see everything.`}
          </Text>
        ) : null}

        <ListSection
          header="Appearance"
          footer="Dark is AMOLED: the canvas is true black, so the pixels that are off use no power."
         hidden={!sectionVisibleForQuery(settingsQuery, "Appearance")}>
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
         hidden={!sectionVisibleForQuery(settingsQuery, "Material")}>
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
         hidden={!sectionVisibleForQuery(settingsQuery, "Cloud models")}>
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

        <ListSection header="Cloud spending" hidden={!sectionVisibleForQuery(settingsQuery, "Cloud spending")}>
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

        <ListSection header="Persona" hidden={!sectionVisibleForQuery(settingsQuery, "Persona")}>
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

        <ListSection header="Generation" hidden={!sectionVisibleForQuery(settingsQuery, "Generation")}>
          <View style={styles.profileRow}>
            {SAMPLING_PRESETS.map(preset => {
              const active =
                detectPreset({
                  temperature: settings.temperature,
                  topP: settings.topP,
                  enableThinking: settings.enableThinking,
                }) === preset.name;
              return (
                <Pressable
                  key={preset.name}
                  onPress={() =>
                    updateSettings({
                      temperature: preset.values.temperature,
                      topP: preset.values.topP,
                      ...(preset.values.enableThinking !== undefined
                        ? { enableThinking: preset.values.enableThinking }
                        : {}),
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${preset.label} preset`}
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.profileChip,
                    {
                      borderColor: theme.border,
                      backgroundColor: active
                        ? theme.accentWash
                        : theme.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.profileChipText,
                      { color: active ? theme.accent : theme.ink },
                    ]}
                  >
                    {preset.label}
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
                    detectPreset({
                      temperature: settings.temperature,
                      topP: settings.topP,
                      enableThinking: settings.enableThinking,
                    }) === 'custom'
                      ? theme.accentWash
                      : theme.surface,
                },
              ]}
              accessibilityLabel="Custom sampling — the sliders below set the values"
            >
              <Text
                style={[
                  styles.profileChipText,
                  {
                    color:
                      detectPreset({
                        temperature: settings.temperature,
                        topP: settings.topP,
                        enableThinking: settings.enableThinking,
                      }) === 'custom'
                        ? theme.accent
                        : theme.ink,
                  },
                ]}
              >
                Custom
              </Text>
            </View>
          </View>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            {(() => {
              const active = detectPreset({
                temperature: settings.temperature,
                topP: settings.topP,
                enableThinking: settings.enableThinking,
              });
              return active === 'custom'
                ? 'Your own mix. Moving a slider reclassifies the preset as Custom — nothing is hidden.'
                : presetByName(active).hint;
            })()}
          </Text>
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
          <Text style={[styles.rowDetail, { color: theme.inkSoft }]}>
            {selectedModel
              ? `Applies to all models. For a per-model value, use the model override below.`
              : 'Select a model to set a per-model override.'}
          </Text>
          {selectedModel ? (
            <SwitchRow
              title={`Use model-specific generation for ${selectedModel.name}`}
              value={modelOverrides[selectedModel.id] !== undefined}
              onValueChange={enabled => {
                if (enabled) {
                  setModelOverride(selectedModel.id, {
                    temperature: settings.temperature,
                    topP: settings.topP,
                    maxTokens: settings.maxTokens,
                    stopSequences: settings.stopSequences ?? [],
                  });
                } else {
                  const next = { ...modelOverrides };
                  delete next[selectedModel.id];
                  setModelOverride(selectedModel.id, undefined as never);
                  Object.keys(next).forEach(k => {
                    if (k !== selectedModel.id) {
                      setModelOverride(k, next[k]!);
                    }
                  });
                }
              }}
              detail="Copies the current shared values for this model only. Shared sliders keep applying to every other model."
            />
          ) : null}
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
          <StopSequencesEditor
            value={settings.stopSequences ?? []}
            onChange={seqs => updateSettings({ stopSequences: seqs })}
          />
        </ListSection>

        <ListSection header="Performance" hidden={!sectionVisibleForQuery(settingsQuery, "Performance")}>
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

        <ListSection header="Benchmark" hidden={!sectionVisibleForQuery(settingsQuery, "Benchmark")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            {selectedModel?.cloud
              ? 'Benchmarks run on this phone only — cloud models are never benchmarked, so no credits are spent measuring.'
              : benchReady
                ? `Measures ${selectedModel?.name ?? 'the loaded model'} with short fixed runs. Numbers usually drop as the phone warms up.`
                : 'Load a local model first. Benchmarks never run on their own — only from this button.'}
          </Text>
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
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            Benchmarks heat the phone and drain the battery — keep it
            plugged in. Thermal state and battery level are not
            measurable in this build and are shown as unknown, never
            guessed.
          </Text>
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

        <ListSection header="Model Doctor" hidden={!sectionVisibleForQuery(settingsQuery, "Model Doctor")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            Checks the model files on this device — present, right size,
            checksum on record, memory fit — and offers a fix for each
            problem. Runs only when asked.
          </Text>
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

        <ListSection header="Agent" hidden={!sectionVisibleForQuery(settingsQuery, "Agent")}>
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
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            {
              CHAT_MODES.find(m => m.mode === resolveMode(settings))
                ?.blurb
            }{' '}
            Modes apply to on-device models; cloud models chat without
            tools.
          </Text>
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

        <ListSection header="Agents" hidden={!sectionVisibleForQuery(settingsQuery, "Agents")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            An agent adds its persona and instructions to every chat
            (and its temperature, when set). Built-ins can be edited
            and duplicated; only your own copies can be deleted.
          </Text>
          <ListRow
            title="No agent"
            detail="Plain chat with your system prompt and settings."
            value={settings.activeAgentId == null ? 'Active' : undefined}
            onPress={() => updateSettings({ activeAgentId: null })}
          />
          {agents.map((agent, i) => {
            const isActive = settings.activeAgentId === agent.id;
            const isEditing = editingAgentId === agent.id;
            return (
              <ListRow
                key={agent.id}
                title={agent.name}
                detail={`${agent.description} · ${agent.personality}`}
                value={
                  isActive
                    ? 'Active'
                    : agent.temperature != null
                      ? `temp ${agent.temperature}`
                      : undefined
                }
                onPress={() => updateSettings({ activeAgentId: agent.id })}
                last={i === agents.length - 1 && !isEditing}
              >
                <View style={styles.agentButtons}>
                  <Pressable
                    onPress={() =>
                      isEditing
                        ? setEditingAgentId(null)
                        : startEditingAgent(agent.id)
                    }
                    accessibilityRole="button"
                    accessibilityLabel={
                      isEditing
                        ? `Cancel editing ${agent.name}`
                        : `Edit ${agent.name}`
                    }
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
                      {isEditing ? 'Close' : 'Edit'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => duplicateAgentAction(agent.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Duplicate ${agent.name}`}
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
                      Duplicate
                    </Text>
                  </Pressable>
                  {!agent.builtin ? (
                    <Pressable
                      onPress={() => deleteAgentAction(agent.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${agent.name}`}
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
                  ) : null}
                </View>
                {isEditing ? (
                  <View style={styles.agentEditor}>
                    <Text
                      style={[styles.agentFieldLabel, { color: theme.inkFaint }]}
                    >
                      Name
                    </Text>
                    <TextInput
                      value={agentDraft.name}
                      onChangeText={name =>
                        setAgentDraft(d => ({ ...d, name }))
                      }
                      accessibilityLabel="Agent name"
                      autoCorrect={false}
                      style={[
                        styles.agentInput,
                        { color: theme.ink, borderColor: theme.border },
                      ]}
                    />
                    <Text
                      style={[styles.agentFieldLabel, { color: theme.inkFaint }]}
                    >
                      Personality
                    </Text>
                    <TextInput
                      value={agentDraft.personality}
                      onChangeText={personality =>
                        setAgentDraft(d => ({ ...d, personality }))
                      }
                      accessibilityLabel="Agent personality"
                      autoCorrect={false}
                      style={[
                        styles.agentInput,
                        { color: theme.ink, borderColor: theme.border },
                      ]}
                    />
                    <Text
                      style={[styles.agentFieldLabel, { color: theme.inkFaint }]}
                    >
                      Instructions
                    </Text>
                    <TextInput
                      value={agentDraft.instructions}
                      onChangeText={instructions =>
                        setAgentDraft(d => ({ ...d, instructions }))
                      }
                      accessibilityLabel="Agent instructions"
                      multiline
                      autoCorrect={false}
                      style={[
                        styles.agentInput,
                        styles.agentInputMulti,
                        { color: theme.ink, borderColor: theme.border },
                      ]}
                    />
                    <SwitchRow
                      title="Override temperature"
                      detail={
                        agentDraft.tempOn
                          ? undefined
                          : 'Off uses the chat temperature setting.'
                      }
                      value={agentDraft.tempOn}
                      onValueChange={tempOn =>
                        setAgentDraft(d => ({ ...d, tempOn }))
                      }
                    />
                    {agentDraft.tempOn ? (
                      <IOSSlider
                        label="Agent temperature"
                        value={agentDraft.temp}
                        min={0}
                        max={2}
                        step={0.1}
                        format={v => v.toFixed(1)}
                        onChange={temp =>
                          setAgentDraft(d => ({ ...d, temp }))
                        }
                      />
                    ) : null}
                    <Pressable
                      onPress={saveAgentDraft}
                      accessibilityRole="button"
                      accessibilityLabel={`Save ${agent.name}`}
                      style={[
                        styles.profileChip,
                        {
                          borderColor: theme.border,
                          backgroundColor: theme.accentWash,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.profileChipText,
                          { color: theme.accent },
                        ]}
                      >
                        Save agent
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </ListRow>
            );
          })}
        </ListSection>

        <ListSection header="Prompt templates" hidden={!sectionVisibleForQuery(settingsQuery, "Prompt templates")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            Reusable drafts. Using one puts its text in your chat
            draft — placeholders like {'{{topic}}'} stay visible
            for you to complete. Nothing sends itself. In chat,
            typing / filters these by name.
          </Text>
          <TextInput
            style={[
              styles.textarea,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                color: theme.ink,
              },
            ]}
            value={tplName}
            onChangeText={setTplName}
            placeholder="Template name"
            placeholderTextColor={theme.inkFaint}
            accessibilityLabel="Template name"
          />
          <TextInput
            style={[
              styles.textarea,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                color: theme.ink,
              },
            ]}
            value={tplBody}
            onChangeText={setTplBody}
            multiline
            placeholder="Template text — use {{placeholders}} for parts to fill in"
            placeholderTextColor={theme.inkFaint}
            accessibilityLabel="Template body"
          />
          <Pressable
            onPress={() => {
              const res = addTemplateAction(tplName, tplBody);
              if (res.ok) {
                setTplName('');
                setTplBody('');
                setTplNotice('Template saved.');
              } else {
                setTplNotice(res.reason ?? 'Could not save the template.');
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Save template"
            style={[styles.profileChip, { borderColor: theme.border, backgroundColor: theme.accentWash }]}
          >
            <Text style={[styles.profileChipText, { color: theme.accent }]}>
              Save template
            </Text>
          </Pressable>
          {tplNotice ? (
            <Text style={[styles.hint, { color: theme.inkSoft }]}>
              {tplNotice}
            </Text>
          ) : null}
          {sortTemplates(templates).map(t => {
            const vars = templateVariables(t.body);
            return (
              <View key={t.id} style={styles.templateRow}>
                <View style={styles.templateTexts}>
                  <Text style={[styles.templateName, { color: theme.ink }]}>
                    {t.favorite ? '★ ' : ''}
                    {t.name}
                  </Text>
                  <Text
                    style={[styles.hint, { color: theme.inkFaint }]}
                    numberOfLines={2}
                  >
                    {t.body}
                  </Text>
                  {vars.length ? (
                    <Text style={[styles.hint, { color: theme.inkFaint }]}>
                      Placeholders: {vars.map(v => `{{${v}}}`).join(', ')}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.templateButtons}>
                  <Pressable
                    onPress={() => {
                      setPendingTemplateText(t.body);
                      setTplNotice(
                        'In your chat draft now — switch to Chat to finish and send it yourself.',
                      );
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Use template ${t.name}`}
                    hitSlop={8}
                  >
                    <Text style={[styles.templateAction, { color: theme.accent }]}>
                      Use
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => toggleTemplateFavoriteAction(t.id)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      t.favorite
                        ? `Unfavorite template ${t.name}`
                        : `Favorite template ${t.name}`
                    }
                    hitSlop={8}
                  >
                    <Text style={[styles.templateAction, { color: theme.inkSoft }]}>
                      {t.favorite ? 'Unfavorite' : 'Favorite'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => deleteTemplateAction(t.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete template ${t.name}`}
                    hitSlop={8}
                  >
                    <Text style={[styles.templateAction, { color: theme.danger }]}>
                      Delete
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
          {templates.length ? (
            <>
              <Text style={[styles.hint, { color: theme.inkFaint }]}>
                Export (select the text to copy it):
              </Text>
              <TextInput
                style={[
                  styles.textarea,
                  {
                    backgroundColor: theme.surfaceSunken,
                    borderColor: theme.border,
                    color: theme.inkSoft,
                  },
                ]}
                value={exportTemplates(templates)}
                editable={false}
                multiline
                accessibilityLabel="Exported templates JSON"
              />
              <TextInput
                style={[
                  styles.textarea,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.ink,
                  },
                ]}
                value={tplImport}
                onChangeText={setTplImport}
                multiline
                placeholder="Paste templates JSON to import"
                placeholderTextColor={theme.inkFaint}
                accessibilityLabel="Import templates JSON"
              />
              <Pressable
                onPress={() => {
                  const res = importTemplatesAction(tplImport);
                  setTplNotice(
                    res.error ??
                      `Imported ${res.added} template${res.added === 1 ? '' : 's'}.`,
                  );
                  if (!res.error) setTplImport('');
                }}
                accessibilityRole="button"
                accessibilityLabel="Import templates"
                style={[styles.profileChip, { borderColor: theme.border, backgroundColor: theme.surface }]}
              >
                <Text style={[styles.profileChipText, { color: theme.ink }]}>
                  Import templates
                </Text>
              </Pressable>
            </>
          ) : null}
        </ListSection>

        <ListSection header="Voice" hidden={!sectionVisibleForQuery(settingsQuery, "Voice")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            Dictation uses this device’s speech recogniser — on
            some phones it may use the network; Evorez Ai cannot
            promise otherwise. The microphone only ever starts from
            the mic button, and transcripts land in your draft for
            review, never sent automatically — unless you opt in
            to hands-free conversation below.
          </Text>
          <SwitchRow
            title="Hands-free conversation"
            detail="Off by default. When on, each reply is read aloud, then your answer is captured by dictation and sent (local models). Cloud answers stop in your draft for the preflight review. Any manual stop, send or chat switch ends the loop. Dictation needs 'Allow network tools'."
            value={settings.conversationMode === true}
            onValueChange={v => updateSettings({ conversationMode: v })}
            icon="mic"
            iconColor="#0A84FF"
          />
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
            hint="How fast read-aloud speaks. Per-answer, from the message actions."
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

        <ListSection header="Storage" hidden={!sectionVisibleForQuery(settingsQuery, "Storage")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            Measured on this phone just now. App-data counts are
            counts — the storage layer does not report their byte
            size, so none is invented here.
          </Text>
          {storageReport ? (
            <>
              <ReadinessRow
                title={`Models — ${formatBytes(storageReport.modelsBytes)}`}
                detail={`${storageReport.modelFiles} model file${storageReport.modelFiles === 1 ? '' : 's'} in app storage`}
              />
              {storageReport.stagingBytes > 0 ? (
                <ReadinessRow
                  title={`Interrupted downloads — ${formatBytes(storageReport.stagingBytes)}`}
                  detail="Partial files; dismiss them from the download queue in Models"
                />
              ) : null}
              <ReadinessRow
                title={`Cache — ${formatBytes(storageReport.cacheBytes)}`}
                detail="Temporary files the system may clear"
              />
              <ReadinessRow
                title={
                  storageReport.freeBytes !== undefined
                    ? `Free space — ${formatBytes(storageReport.freeBytes)}`
                    : 'Free space — unknown'
                }
                detail={`${storageReport.counts.conversations} conversations (${storageReport.counts.messages} messages), ${storageReport.counts.documents} documents, ${storageReport.counts.memories} memories, ${storageReport.counts.templates} templates`}
              />
            </>
          ) : (
            <Text style={[styles.hint, { color: theme.inkSoft }]}>
              Measuring…
            </Text>
          )}
          <Pressable
            onPress={() => void refreshStorage()}
            accessibilityRole="button"
            accessibilityLabel="Refresh storage figures"
            style={[styles.profileChip, { borderColor: theme.border, backgroundColor: theme.surface }]}
          >
            <Text style={[styles.profileChipText, { color: theme.ink }]}>
              Refresh
            </Text>
          </Pressable>
        </ListSection>

        <ListSection header="Backup" hidden={!sectionVisibleForQuery(settingsQuery, "Backup")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            An encrypted copy of your chats, documents, memories,
            templates, agents and settings — protected by a password
            only you know. Cloud API keys and temporary chats are
            never included. Restoring replaces what is on this
            phone (your previous data is kept until the restore
            succeeds, and cloud keys on this phone are preserved).
          </Text>
          <SwitchRow
            title="Require biometric unlock"
            detail={
              bioAvail === null
                ? 'Checking this device…'
                : bioAvail.available
                  ? bioAvail.hasBiometric
                    ? 'Fingerprint, face, or device PIN at every launch.'
                    : 'Device PIN at every launch.'
                  : 'Not available here: no biometric enrolled and no device PIN set. The lock stays off rather than risk locking you out.'
            }
            value={settings.biometricLock === true}
            onValueChange={next => {
              if (next && bioAvail && !bioAvail.available) {
                setBackupNotice({
                  text: 'Biometric unlock cannot be enabled: this device has no biometric or device PIN to unlock with.',
                  error: true,
                });
                return;
              }
              void updateSettings({ biometricLock: next });
            }}
          />
          <TextInput
            value={backupPw}
            onChangeText={setBackupPw}
            placeholder="Backup password (8+ characters)"
            placeholderTextColor={theme.inkFaint}
            accessibilityLabel="Backup password"
            secureTextEntry
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="done"
            style={[
              styles.stopInput,
              { borderColor: theme.border, color: theme.ink, backgroundColor: theme.surface },
            ]}
          />
          <Pressable
            onPress={() => void handleExportBackup()}
            disabled={backupBusy || backupPw.length < 8}
            accessibilityRole="button"
            accessibilityLabel="Export encrypted backup"
            accessibilityState={{ disabled: backupBusy || backupPw.length < 8 }}
            style={[styles.profileChip, { borderColor: theme.border, backgroundColor: theme.surface }]}
          >
            <Text style={[styles.profileChipText, { color: theme.ink }]}>
              {backupBusy ? 'Working…' : 'Export encrypted backup'}
            </Text>
          </Pressable>
          <TextInput
            value={backupText}
            onChangeText={setBackupText}
            placeholder="Paste a backup here to restore it"
            placeholderTextColor={theme.inkFaint}
            accessibilityLabel="Backup text"
            multiline
            autoCorrect={false}
            autoCapitalize="none"
            style={[
              styles.stopInput,
              styles.backupImportInput,
              { borderColor: theme.border, color: theme.ink, backgroundColor: theme.surface },
            ]}
          />
          <View style={styles.profileRow}>
            <Pressable
              onPress={handlePreviewBackup}
              disabled={backupBusy || !backupText.trim()}
              accessibilityRole="button"
              accessibilityLabel="Preview backup"
              accessibilityState={{ disabled: backupBusy || !backupText.trim() }}
              style={[styles.profileChip, { borderColor: theme.border, backgroundColor: theme.surface }]}
            >
              <Text style={[styles.profileChipText, { color: theme.ink }]}>
                Preview backup
              </Text>
            </Pressable>
            {backupPreview ? (
              <Pressable
                onPress={() => void handleRestoreBackup()}
                disabled={backupBusy}
                accessibilityRole="button"
                accessibilityLabel="Restore backup"
                accessibilityState={{ disabled: backupBusy }}
                style={[styles.profileChip, { borderColor: theme.border, backgroundColor: theme.accentWash }]}
              >
                <Text style={[styles.profileChipText, { color: theme.ink }]}>
                  Restore this backup
                </Text>
              </Pressable>
            ) : null}
          </View>
          {backupNotice ? (
            <Text
              style={[
                styles.profileBlurb,
                { color: backupNotice.error ? theme.danger : theme.inkSoft },
              ]}
            >
              {backupNotice.text}
            </Text>
          ) : null}
        </ListSection>

        <ListSection header="Offline readiness" hidden={!sectionVisibleForQuery(settingsQuery, "Offline readiness")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            Checks what still works with no network, measured now.
            Nothing here contacts a server.
          </Text>
          {readiness ? (
            <>
              <Text
                style={[
                  styles.hint,
                  { color: readiness.readyForLocalChat ? theme.accent : theme.danger },
                ]}
              >
                {readiness.readyForLocalChat
                  ? 'Ready for on-device chat.'
                  : 'Local chat needs a downloaded model first.'}
              </Text>
              {readiness.checks.map(check => (
                <View key={check.id} style={styles.templateRow}>
                  <View style={styles.templateTexts}>
                    <Text style={[styles.templateName, { color: theme.ink }]}>
                      {check.status === 'ok' ? '✓ ' : check.status === 'warn' ? '! ' : '? '}
                      {check.label}
                    </Text>
                    <Text style={[styles.hint, { color: theme.inkFaint }]}>
                      {check.detail}
                    </Text>
                    {check.repair ? (
                      <Text style={[styles.hint, { color: theme.inkSoft }]}>
                        Fix: {check.repair}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </>
          ) : null}
          <Pressable
            onPress={() => {
              setChecking(true);
              void buildReadinessReport({
                conversations: conversations.length,
                messages: conversations.reduce(
                  (n, c) => n + c.messages.length,
                  0,
                ),
                documents: documents.length,
                memories: memories.length,
                templates: templates.length,
                allowNetworkTools: settings.allowNetworkTools,
              })
                .then(report => {
                  setReadiness(report);
                  setStorageReport(report.storage);
                })
                .finally(() => setChecking(false));
            }}
            accessibilityRole="button"
            accessibilityLabel="Run offline readiness checks"
            style={[styles.profileChip, { borderColor: theme.border, backgroundColor: theme.surface }]}
          >
            <Text style={[styles.profileChipText, { color: theme.ink }]}>
              {checking ? 'Checking…' : 'Run checks'}
            </Text>
          </Pressable>
        </ListSection>

        <ListSection header="Knowledge" hidden={!sectionVisibleForQuery(settingsQuery, "Knowledge")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            Text documents you add stay on this phone. When one is
            active, matching passages join your questions — by
            meaning when a local model has indexed the document
            (embeddings, computed on this phone), by keyword
            otherwise; the passage header says which. PDF/Word
            files are refused with the reason, never half-read.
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
          {documents.map((doc, i) => {
            const isActive = activeDocument?.id === doc.id;
            return (
              <ListRow
                key={doc.id}
                title={doc.name}
                detail={`${doc.chunks.length} passages · ${(
                  doc.textLength / 1000
                ).toFixed(1)}k chars`}
                value={isActive ? 'Asking' : undefined}
                last={i === documents.length - 1}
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
          {documents.length === 0 ? (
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

        <ListSection header="Personal memory" hidden={!sectionVisibleForQuery(settingsQuery, "Personal memory")}>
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
                  ...(settings.activeAgentId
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
                        ? (settings.activeAgentId ?? undefined)
                        : undefined;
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
              No memories match “{memoryQuery.trim()}”.
            </Text>
          ) : null}
          {memories.length > 0 ? (
            <ListRow
              title="Forget everything"
              detail="Deletes every stored memory. Chats are not touched."
              destructive
              last
              onPress={() => clearMemoriesAction()}
            />
          ) : null}
        </ListSection>

        <ListSection header="Context" hidden={!sectionVisibleForQuery(settingsQuery, "Context")}>
          <Text style={[styles.profileBlurb, { color: theme.inkFaint }]}>
            Character estimates for the active chat (about 4
            characters ≈ 1 token). Document passages and quotes
            add to this per message.
          </Text>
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

        <ListSection header="Memory" hidden={!sectionVisibleForQuery(settingsQuery, "Memory")}>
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
         hidden={!sectionVisibleForQuery(settingsQuery, "About")}>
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
  templateRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  templateTexts: { flex: 1 },
  templateName: { fontSize: 14.5, fontWeight: '600' },
  templateButtons: { gap: spacing.xs, alignItems: 'flex-end' },
  templateAction: { fontSize: 13.5, fontWeight: '600', paddingVertical: 2 },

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
  stopEditor: { paddingVertical: 10, gap: 8 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stopText: { flex: 1, fontSize: 14 },
  stopRemove: { fontSize: 13, fontWeight: '700' },
  stopInput: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
  },
  stopAdd: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  backupImportInput: { minHeight: 84, textAlignVertical: 'top' },

  settingsSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
    minHeight: 48,
  },
  settingsSearchInput: { flex: 1, fontSize: 16, paddingVertical: spacing.sm },

  rowDetail: { fontSize: 13, lineHeight: 17, marginTop: 2 },
});
