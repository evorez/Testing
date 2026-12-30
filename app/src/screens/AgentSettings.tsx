import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '../store/AppContext';
import {
  AGENT_AVATARS,
  BUILTIN_AGENTS,
  type AgentAvatar,
} from '../store/agents';
import type { AgentImportDraft } from '../store/agentPortable';
import {
  exportAgent,
  importAgentFile,
  shareAgent,
} from '../store/agentPortableIO';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { IOSSlider } from '../components/IOSSlider';
import { IOSSwitch } from '../components/IOSSwitch';
import { ListRow, ListSection } from '../components/ListSection';
import { AssistantAvatar } from '../components/AssistantAvatar';
import { Icon } from '../components/Icon';

/** Collapsed agent cards with an explicit, small-screen-safe editor. */
export function AgentSettings() {
  const theme = useTheme();
  const {
    agents,
    conversations,
    settings,
    updateSettings,
    updateAgentAction,
    duplicateAgentAction,
    importAgentAction,
    deleteAgentAction,
    restoreBuiltinAgentsAction,
  } = useApp();
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [importDraft, setImportDraft] = useState<AgentImportDraft | null>(null);
  const [importReview, setImportReview] = useState({
    allowNetworkTools: false,
    allowMemory: false,
  });
  const [importBusy, setImportBusy] = useState(false);
  const [draft, setDraft] = useState({
    name: '',
    description: '',
    personality: '',
    instructions: '',
    avatar: null as AgentAvatar | null,
    tempOn: false,
    temp: 0.7,
    modelId: '',
    voiceLocale: '',
    voiceId: '',
    toolsOn: false,
    memoryOn: false,
    isolateMemory: false,
  });

  const startEditing = (id: string) => {
    const agent = agents.find(item => item.id === id);
    if (!agent) return;
    setEditingAgentId(id);
    setDraft({
      name: agent.name,
      description: agent.description,
      personality: agent.personality,
      instructions: agent.instructions,
      avatar: agent.avatar ?? null,
      tempOn: agent.temperature != null,
      temp: agent.temperature ?? settings.temperature,
      modelId: agent.modelId ?? '',
      voiceLocale: agent.voiceLocale ?? '',
      voiceId: agent.voiceId ?? '',
      toolsOn: agent.allowNetworkTools ?? settings.allowNetworkTools,
      memoryOn: agent.memoryEnabled ?? settings.memoryEnabled,
      isolateMemory: agent.isolateMemory ?? false,
    });
  };

  const save = () => {
    if (!editingAgentId) return;
    if (!draft.name.trim()) {
      Alert.alert('Agent name required', 'Enter a name before saving.');
      return;
    }
    updateAgentAction(editingAgentId, {
      name: draft.name,
      description: draft.description,
      personality: draft.personality,
      instructions: draft.instructions,
      avatar: draft.avatar,
      temperature: draft.tempOn ? draft.temp : null,
      modelId: draft.modelId.trim(),
      voiceLocale: draft.voiceLocale.trim(),
      voiceId: draft.voiceId.trim(),
      allowNetworkTools: draft.toolsOn,
      memoryEnabled: draft.memoryOn,
      isolateMemory: draft.isolateMemory,
    });
    setEditingAgentId(null);
  };

  const chooseImport = async () => {
    setImportBusy(true);
    try {
      const result = await importAgentFile();
      if (!result.ok) {
        Alert.alert('Import not enabled', result.error);
        return;
      }
      // Parsing only creates a review draft. Nothing is added to agents yet.
      setImportDraft(result.draft);
      setImportReview({ allowNetworkTools: false, allowMemory: false });
    } catch (error) {
      Alert.alert('Import not enabled', (error as Error).message);
    } finally {
      setImportBusy(false);
    }
  };

  const confirmImport = () => {
    if (!importDraft) return;
    const result = importAgentAction(importDraft, {
      ...importReview,
      confirmed: true,
    });
    if (!result.ok) {
      Alert.alert('Import not enabled', result.error);
      return;
    }
    setImportDraft(null);
    setImportReview({ allowNetworkTools: false, allowMemory: false });
    Alert.alert(
      'Agent imported',
      `${result.agent.name} was added with the reviewed permissions.`,
    );
  };

  const exportOne = async (agent: (typeof agents)[number]) => {
    try {
      await exportAgent(agent);
      Alert.alert('Agent exported', 'The secret-free definition was saved.');
    } catch (error) {
      Alert.alert('Export failed', (error as Error).message);
    }
  };

  const shareOne = async (agent: (typeof agents)[number]) => {
    try {
      await shareAgent(agent);
    } catch (error) {
      Alert.alert('Share failed', (error as Error).message);
    }
  };

  const confirmDelete = (id: string, name: string) => {
    const builtin = agents.some(agent => agent.id === id && agent.builtin);
    const affected = conversations.filter(
      conversation => conversation.agentId === id,
    ).length;
    const reassignment = affected
      ? ` ${affected} conversation${affected === 1 ? '' : 's'} will be preserved and require reassignment.`
      : '';
    Alert.alert(
      'Delete agent?',
      builtin
        ? `Delete ${name}? You can restore built-in agents later.${reassignment}`
        : `Delete ${name}? This cannot be undone.${reassignment}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteAgentAction(id);
            if (editingAgentId === id) setEditingAgentId(null);
          },
        },
      ],
    );
  };

  const showRestore = BUILTIN_AGENTS.some(
    builtin => !agents.some(agent => agent.id === builtin.id),
  );

  return (
    <ListSection header="Agents">
      <Pressable
        onPress={chooseImport}
        disabled={importBusy}
        accessibilityRole="button"
        accessibilityLabel="Import agent definition"
        accessibilityState={{ disabled: importBusy, busy: importBusy }}
        style={[styles.importRow, { borderColor: theme.border }]}
      >
        <Text style={[styles.actionText, { color: theme.accent }]}>
          {importBusy ? 'Reading definition…' : 'Import agent definition'}
        </Text>
        <Text style={[styles.detail, { color: theme.inkFaint }]}>
          Review permissions before an agent is enabled.
        </Text>
      </Pressable>
      {importDraft ? (
        <View style={[styles.importReview, { borderColor: theme.border }]}>
          <Text style={[styles.rowTitle, { color: theme.ink }]}>
            Review {importDraft.name}
          </Text>
          <Text style={[styles.detail, { color: theme.inkFaint }]}>
            This parsed definition is not active yet. Check the requested
            permissions, then explicitly confirm the import.
          </Text>
          <Text style={[styles.importInstructions, { color: theme.inkSoft }]}>
            {importDraft.instructions}
          </Text>
          <OptionSwitch
            title="Review network tools"
            detail={
              importDraft.allowNetworkTools
                ? 'The definition requests network tools. Approve only if you trust them.'
                : 'Not requested by this definition; network tools stay off.'
            }
            value={importReview.allowNetworkTools}
            disabled={!importDraft.allowNetworkTools}
            onValueChange={allowNetworkTools =>
              setImportReview(current => ({
                ...current,
                allowNetworkTools,
              }))
            }
            label="Review imported network tools"
          />
          <OptionSwitch
            title="Review memory"
            detail={
              importDraft.memoryEnabled
                ? 'The definition requests memory. Approve only if you trust it.'
                : 'Not requested by this definition; memory stays off.'
            }
            value={importReview.allowMemory}
            disabled={!importDraft.memoryEnabled}
            onValueChange={allowMemory =>
              setImportReview(current => ({ ...current, allowMemory }))
            }
            label="Review imported memory"
          />
          <View style={styles.editorActions}>
            <Pressable
              onPress={confirmImport}
              accessibilityRole="button"
              accessibilityLabel="Confirm imported agent permissions"
              style={[
                styles.editorButton,
                { backgroundColor: theme.accentWash, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.actionText, { color: theme.accent }]}>
                Confirm and import
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setImportDraft(null)}
              accessibilityRole="button"
              accessibilityLabel="Cancel agent import"
              style={[styles.editorButton, { borderColor: theme.border }]}
            >
              <Text style={[styles.actionText, { color: theme.inkSoft }]}>
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      <ListRow
        title="No agent"
        value={settings.activeAgentId == null ? 'Active' : undefined}
        onPress={() => updateSettings({ activeAgentId: null })}
        last={agents.length === 0 && !showRestore}
      />
      {showRestore ? (
        <ListRow
          title="Restore built-in agents"
          onPress={restoreBuiltinAgentsAction}
          last={agents.length === 0}
        />
      ) : null}
      {agents.map((agent, index) => {
        const isActive = settings.activeAgentId === agent.id;
        const isEditing = editingAgentId === agent.id;
        return (
          <View
            key={agent.id}
            style={[
              styles.agentCard,
              index < agents.length - 1 && [
                styles.separator,
                { borderBottomColor: theme.border },
              ],
            ]}
          >
            <Pressable
              onPress={() => (isEditing ? setEditingAgentId(null) : startEditing(agent.id))}
              accessibilityRole="button"
              accessibilityLabel={isEditing ? `Close editing ${agent.name}` : `Edit ${agent.name}`}
              accessibilityState={{ selected: isActive }}
              style={({ pressed }) => [styles.selectButton, { opacity: pressed ? 0.65 : 1 }]}
            >
              <AssistantAvatar
                agent={agent}
                size={40}
                backgroundColor={theme.surfaceSunken}
                color={theme.accent}
              />
              <View style={styles.agentSummary}>
                <View style={styles.nameRow}>
                  <Text style={[styles.agentName, { color: theme.ink }]} numberOfLines={1}>
                    {agent.name}
                  </Text>
                  {isActive ? <Text style={[styles.active, { color: theme.accent }]}>Active</Text> : null}
                </View>
                <Text style={[styles.agentDescription, { color: theme.inkFaint }]} numberOfLines={2}>
                  {agent.description || agent.personality}
                </Text>
              </View>
              <Text style={[styles.editHint, { color: theme.accent }]}>Edit</Text>
            </Pressable>

            {!isEditing ? (
              <View style={styles.cardActions}>
                <Pressable
                  onPress={() => updateSettings({ activeAgentId: agent.id })}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${agent.name}`}
                  accessibilityState={{ selected: isActive }}
                  style={[styles.actionButton, { borderColor: theme.border }]}
                >
                  <Text style={[styles.actionText, { color: theme.accent }]}>{isActive ? 'Active' : 'Use'}</Text>
                </Pressable>
                <Pressable
                  onPress={() => duplicateAgentAction(agent.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Duplicate ${agent.name}`}
                  style={[styles.actionButton, { borderColor: theme.border }]}
                >
                  <Text style={[styles.actionText, { color: theme.accent }]}>Duplicate</Text>
                </Pressable>
                <Pressable
                  onPress={() => void exportOne(agent)}
                  accessibilityRole="button"
                  accessibilityLabel={`Export ${agent.name}`}
                  style={[styles.actionButton, { borderColor: theme.border }]}
                >
                  <Text style={[styles.actionText, { color: theme.accent }]}>Export</Text>
                </Pressable>
                <Pressable
                  onPress={() => void shareOne(agent)}
                  accessibilityRole="button"
                  accessibilityLabel={`Share ${agent.name}`}
                  style={[styles.actionButton, { borderColor: theme.border }]}
                >
                  <Text style={[styles.actionText, { color: theme.accent }]}>Share</Text>
                </Pressable>
                <Pressable
                  onPress={() => confirmDelete(agent.id, agent.name)}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${agent.name}`}
                  style={[styles.actionButton, { borderColor: theme.danger }]}
                >
                  <Text style={[styles.actionText, { color: theme.danger }]}>Delete</Text>
                </Pressable>
              </View>
            ) : null}

            {isEditing ? (
              <View style={styles.editor}>
                <Field label="Name" theme={theme}>
                  <TextInput
                    value={draft.name}
                    onChangeText={name => setDraft(current => ({ ...current, name }))}
                    accessibilityLabel="Agent name"
                    autoCorrect={false}
                    style={[styles.input, { color: theme.ink, borderColor: theme.border }]}
                  />
                </Field>
                <Field label="Description" theme={theme}>
                  <TextInput
                    value={draft.description}
                    onChangeText={description => setDraft(current => ({ ...current, description }))}
                    accessibilityLabel="Agent description"
                    multiline
                    style={[styles.input, styles.multilineInput, { color: theme.ink, borderColor: theme.border }]}
                  />
                </Field>
                <Field label="Personality" theme={theme}>
                  <TextInput
                    value={draft.personality}
                    onChangeText={personality => setDraft(current => ({ ...current, personality }))}
                    accessibilityLabel="Agent personality"
                    multiline
                    style={[styles.input, styles.multilineInput, { color: theme.ink, borderColor: theme.border }]}
                  />
                </Field>
                <Field label="Instructions" theme={theme}>
                  <TextInput
                    value={draft.instructions}
                    onChangeText={instructions => setDraft(current => ({ ...current, instructions }))}
                    accessibilityLabel="Agent instructions"
                    multiline
                    autoCorrect={false}
                    style={[styles.input, styles.multilineInput, { color: theme.ink, borderColor: theme.border }]}
                  />
                </Field>
                <Field
                  label="Avatar"
                  theme={theme}
                  hint="Choose a vector icon, or use the default assistant avatar."
                >
                  <View style={styles.avatarChoices}>
                    <Pressable
                      onPress={() =>
                        setDraft(current => ({ ...current, avatar: null }))
                      }
                      accessibilityRole="button"
                      accessibilityLabel="Use default avatar"
                      accessibilityState={{ selected: draft.avatar === null }}
                      style={[
                        styles.avatarChoice,
                        {
                          borderColor:
                            draft.avatar === null ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      <Text style={[styles.actionText, { color: theme.inkSoft }]}>
                        Default
                      </Text>
                    </Pressable>
                    {AGENT_AVATARS.map(avatar => (
                      <Pressable
                        key={avatar}
                        onPress={() =>
                          setDraft(current => ({ ...current, avatar }))
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Use ${avatar} avatar`}
                        accessibilityState={{ selected: draft.avatar === avatar }}
                        style={[
                          styles.avatarChoice,
                          {
                            borderColor:
                              draft.avatar === avatar
                                ? theme.accent
                                : theme.border,
                          },
                        ]}
                      >
                        <Icon name={avatar} size={18} color={theme.accent} />
                        <Text style={[styles.actionText, { color: theme.inkSoft }]}>
                          {avatar}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </Field>
                <Field label="Model ID (optional)" theme={theme} hint="Leave blank to inherit the chat model. Use an exact catalogue ID.">
                  <TextInput
                    value={draft.modelId}
                    onChangeText={modelId => setDraft(current => ({ ...current, modelId }))}
                    accessibilityLabel="Agent model ID"
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="Inherit chat model"
                    placeholderTextColor={theme.inkFaint}
                    style={[styles.input, { color: theme.ink, borderColor: theme.border }]}
                  />
                </Field>
                <View style={styles.twoFields}>
                  <Field label="Voice locale (optional)" theme={theme}>
                    <TextInput
                      value={draft.voiceLocale}
                      onChangeText={voiceLocale => setDraft(current => ({ ...current, voiceLocale }))}
                      accessibilityLabel="Agent voice locale"
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder={settings.voiceLocale}
                      placeholderTextColor={theme.inkFaint}
                      style={[styles.input, { color: theme.ink, borderColor: theme.border }]}
                    />
                  </Field>
                  <Field label="Voice ID (optional)" theme={theme}>
                    <TextInput
                      value={draft.voiceId}
                      onChangeText={voiceId => setDraft(current => ({ ...current, voiceId }))}
                      accessibilityLabel="Agent voice ID"
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="Device default"
                      placeholderTextColor={theme.inkFaint}
                      style={[styles.input, { color: theme.ink, borderColor: theme.border }]}
                    />
                  </Field>
                </View>

                <View style={styles.temperatureRow}>
                  <View style={styles.temperatureText}>
                    <Text style={[styles.rowTitle, { color: theme.ink }]}>Override temperature</Text>
                    {!draft.tempOn ? <Text style={[styles.detail, { color: theme.inkFaint }]}>Off uses the chat temperature setting.</Text> : null}
                  </View>
                  <IOSSwitch
                    value={draft.tempOn}
                    onValueChange={tempOn => setDraft(current => ({ ...current, tempOn }))}
                    accessibilityLabel="Override temperature"
                  />
                </View>
                {draft.tempOn ? (
                  <IOSSlider label="Agent temperature" value={draft.temp} min={0} max={2} step={0.1} format={value => value.toFixed(1)} onChange={temp => setDraft(current => ({ ...current, temp }))} />
                ) : null}

                <OptionSwitch
                  title="Allow network tools"
                  detail="Only affects local agent tools. Cloud turns never execute these local tools."
                  value={draft.toolsOn}
                  onValueChange={toolsOn => setDraft(current => ({ ...current, toolsOn }))}
                  label="Agent network tools"
                />
                <OptionSwitch
                  title="Use memory"
                  detail="When off, this assistant receives no stored memories."
                  value={draft.memoryOn}
                  onValueChange={memoryOn => setDraft(current => ({ ...current, memoryOn }))}
                  label="Agent memory"
                />
                <OptionSwitch
                  title="Isolate memory"
                  detail="Use only memories scoped to this assistant, not global or project memories."
                  value={draft.isolateMemory}
                  onValueChange={isolateMemory => setDraft(current => ({ ...current, isolateMemory }))}
                  label="Isolate agent memory"
                />

                <View style={styles.editorActions}>
                  <Pressable onPress={save} accessibilityRole="button" accessibilityLabel={`Save ${agent.name}`} style={[styles.editorButton, { backgroundColor: theme.accentWash, borderColor: theme.border }]}>
                    <Text style={[styles.actionText, { color: theme.accent }]}>Save agent</Text>
                  </Pressable>
                  <Pressable onPress={() => setEditingAgentId(null)} accessibilityRole="button" accessibilityLabel={`Cancel editing ${agent.name}`} style={[styles.editorButton, { borderColor: theme.border }]}>
                    <Text style={[styles.actionText, { color: theme.inkSoft }]}>Cancel</Text>
                  </Pressable>
                  <Pressable onPress={() => duplicateAgentAction(agent.id)} accessibilityRole="button" accessibilityLabel={`Duplicate ${agent.name}`} style={[styles.editorButton, { borderColor: theme.border }]}>
                    <Text style={[styles.actionText, { color: theme.accent }]}>Duplicate</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
    </ListSection>
  );
}

function Field({ label, hint, theme, children }: { label: string; hint?: string; theme: ReturnType<typeof useTheme>; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: theme.inkFaint }]}>{label}</Text>
      {hint ? <Text style={[styles.detail, { color: theme.inkFaint }]}>{hint}</Text> : null}
      {children}
    </View>
  );
}

function OptionSwitch({ title, detail, value, onValueChange, label, disabled }: { title: string; detail: string; value: boolean; onValueChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.optionRow}>
      <View style={styles.optionText}>
        <Text style={[styles.rowTitle, { color: theme.ink }]}>{title}</Text>
        <Text style={[styles.detail, { color: theme.inkFaint }]}>{detail}</Text>
      </View>
      <IOSSwitch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={label}
        disabled={disabled}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  importRow: {
    minHeight: 52,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  importReview: {
    gap: spacing.sm,
    margin: spacing.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
  },
  importInstructions: { ...typography.caption, maxHeight: 180 },
  avatarChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  avatarChoice: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
  },
  agentCard: { minWidth: 0, width: '100%' },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth },
  selectButton: { width: '100%', minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  agentSummary: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  agentName: { ...typography.body, fontWeight: '600', flexShrink: 1 },
  active: { ...typography.caption, fontWeight: '600' },
  agentDescription: { ...typography.caption, marginTop: 2 },
  editHint: { ...typography.caption, fontWeight: '600' },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  actionButton: { minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill },
  actionText: { ...typography.caption, fontWeight: '600' },
  editor: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md, width: '100%', minWidth: 0 },
  field: { width: '100%', minWidth: 0, gap: spacing.xs },
  fieldLabel: { ...typography.caption, fontWeight: '600' },
  input: { width: '100%', minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, fontSize: 15 },
  multilineInput: { minHeight: 76, textAlignVertical: 'top' },
  twoFields: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, width: '100%' },
  temperatureRow: { minHeight: 52, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  temperatureText: { flex: 1, minWidth: 180 },
  rowTitle: { ...typography.body },
  detail: { ...typography.caption, marginTop: 2 },
  optionRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  optionText: { flex: 1, minWidth: 0 },
  editorActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, width: '100%' },
  editorButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill },
});
