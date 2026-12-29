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
import { BUILTIN_AGENTS } from '../store/agents';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { IOSSlider } from '../components/IOSSlider';
import { IOSSwitch } from '../components/IOSSwitch';
import { ListRow, ListSection } from '../components/ListSection';

/** Collapsed agent cards with an explicit, safe editor and delete flow. */
export function AgentSettings() {
  const theme = useTheme();
  const {
    agents,
    settings,
    updateSettings,
    updateAgentAction,
    duplicateAgentAction,
    deleteAgentAction,
    restoreBuiltinAgentsAction,
  } = useApp();
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    name: '',
    personality: '',
    instructions: '',
    tempOn: false,
    temp: 0.7,
  });

  const startEditing = (id: string) => {
    const agent = agents.find(item => item.id === id);
    if (!agent) return;
    setEditingAgentId(id);
    setDraft({
      name: agent.name,
      personality: agent.personality,
      instructions: agent.instructions,
      tempOn: agent.temperature != null,
      temp: agent.temperature ?? settings.temperature,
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
      personality: draft.personality,
      instructions: draft.instructions,
      temperature: draft.tempOn ? draft.temp : null,
    });
    setEditingAgentId(null);
  };

  const confirmDelete = (id: string, name: string) => {
    const builtin = agents.some(agent => agent.id === id && agent.builtin);
    Alert.alert(
      'Delete agent?',
      builtin
        ? `Delete ${name}? You can restore built-in agents later.`
        : `Delete ${name}? This cannot be undone.`,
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
            <View style={styles.collapsedRow}>
              <Pressable
                onPress={() =>
                  isEditing ? setEditingAgentId(null) : startEditing(agent.id)
                }
                accessibilityRole="button"
                accessibilityLabel={
                  isEditing
                    ? `Close editing ${agent.name}`
                    : `Edit ${agent.name}`
                }
                accessibilityState={{ selected: isActive }}
                style={({ pressed }) => [
                  styles.selectButton,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <Text style={[styles.agentName, { color: theme.ink }]}>
                  {agent.name}
                </Text>
                {isActive ? (
                  <Text style={[styles.active, { color: theme.accent }]}>
                    Active
                  </Text>
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => updateSettings({ activeAgentId: agent.id })}
                accessibilityRole="button"
                accessibilityLabel={`Use ${agent.name}`}
                accessibilityState={{ selected: isActive }}
                style={({ pressed }) => [
                  styles.actionButton,
                  {
                    borderColor: theme.border,
                    opacity: pressed ? 0.65 : 1,
                  },
                ]}
              >
                <Text style={[styles.actionText, { color: theme.accent }]}>
                  Use
                </Text>
              </Pressable>
              <Pressable
                onPress={() => confirmDelete(agent.id, agent.name)}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${agent.name}`}
                style={({ pressed }) => [
                  styles.actionButton,
                  {
                    borderColor: theme.danger,
                    opacity: pressed ? 0.65 : 1,
                  },
                ]}
              >
                <Text style={[styles.actionText, { color: theme.danger }]}>
                  Delete
                </Text>
              </Pressable>
            </View>

            {isEditing ? (
              <View style={styles.editor}>
                <Text style={[styles.fieldLabel, { color: theme.inkFaint }]}>
                  Name
                </Text>
                <TextInput
                  value={draft.name}
                  onChangeText={name =>
                    setDraft(current => ({ ...current, name }))
                  }
                  accessibilityLabel="Agent name"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    { color: theme.ink, borderColor: theme.border },
                  ]}
                />
                <Text style={[styles.fieldLabel, { color: theme.inkFaint }]}>
                  Personality
                </Text>
                <TextInput
                  value={draft.personality}
                  onChangeText={personality =>
                    setDraft(current => ({ ...current, personality }))
                  }
                  accessibilityLabel="Agent personality"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    { color: theme.ink, borderColor: theme.border },
                  ]}
                />
                <Text style={[styles.fieldLabel, { color: theme.inkFaint }]}>
                  Instructions
                </Text>
                <TextInput
                  value={draft.instructions}
                  onChangeText={instructions =>
                    setDraft(current => ({ ...current, instructions }))
                  }
                  accessibilityLabel="Agent instructions"
                  multiline
                  autoCorrect={false}
                  style={[
                    styles.input,
                    styles.multilineInput,
                    { color: theme.ink, borderColor: theme.border },
                  ]}
                />
                <View style={styles.temperatureRow}>
                  <View style={styles.temperatureText}>
                    <Text style={[styles.rowTitle, { color: theme.ink }]}>
                      Override temperature
                    </Text>
                    {!draft.tempOn ? (
                      <Text style={[styles.detail, { color: theme.inkFaint }]}>
                        Off uses the chat temperature setting.
                      </Text>
                    ) : null}
                  </View>
                  <IOSSwitch
                    value={draft.tempOn}
                    onValueChange={tempOn =>
                      setDraft(current => ({ ...current, tempOn }))
                    }
                    accessibilityLabel="Override temperature"
                  />
                </View>
                {draft.tempOn ? (
                  <IOSSlider
                    label="Agent temperature"
                    value={draft.temp}
                    min={0}
                    max={2}
                    step={0.1}
                    format={value => value.toFixed(1)}
                    onChange={temp =>
                      setDraft(current => ({ ...current, temp }))
                    }
                  />
                ) : null}
                <View style={styles.editorActions}>
                  <Pressable
                    onPress={save}
                    accessibilityRole="button"
                    accessibilityLabel={`Save ${agent.name}`}
                    style={({ pressed }) => [
                      styles.editorButton,
                      {
                        backgroundColor: theme.accentWash,
                        borderColor: theme.border,
                        opacity: pressed ? 0.65 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.actionText, { color: theme.accent }]}>
                      Save agent
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setEditingAgentId(null)}
                    accessibilityRole="button"
                    accessibilityLabel={`Cancel editing ${agent.name}`}
                    style={({ pressed }) => [
                      styles.editorButton,
                      {
                        borderColor: theme.border,
                        opacity: pressed ? 0.65 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.actionText, { color: theme.inkSoft }]}>
                      Cancel
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => duplicateAgentAction(agent.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Duplicate ${agent.name}`}
                    style={({ pressed }) => [
                      styles.editorButton,
                      {
                        borderColor: theme.border,
                        opacity: pressed ? 0.65 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.actionText, { color: theme.accent }]}>
                      Duplicate
                    </Text>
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

const styles = StyleSheet.create({
  agentCard: { minWidth: 0 },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth },
  collapsedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 64,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  selectButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  agentName: { ...typography.body, flexShrink: 1 },
  active: { ...typography.caption, fontWeight: '600' },
  actionButton: {
    minWidth: 48,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
  },
  actionText: { ...typography.caption, fontWeight: '600' },
  editor: {
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  fieldLabel: { ...typography.caption, fontWeight: '600' },
  input: {
    minHeight: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    fontSize: 15,
  },
  multilineInput: { minHeight: 76, textAlignVertical: 'top' },
  temperatureRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  temperatureText: { flex: 1 },
  rowTitle: { ...typography.body },
  detail: { ...typography.caption, marginTop: 2 },
  editorActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  editorButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
  },
});
