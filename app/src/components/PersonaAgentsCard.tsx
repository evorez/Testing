import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import type { AgentPreset } from '../store/agents';
import { Icon } from './Icon';

/**
 * The compact homepage Persona / Agents card.
 *
 * Persona instructions can be edited here without opening a long settings
 * page. Agents stay as collapsed, directly selectable cards; the full editor
 * remains a separate destination.
 */
export function PersonaAgentsCard({
  agents,
  activeAgent,
  systemPrompt,
  onChangeSystemPrompt,
  onOpenPersona,
  onOpenAgents,
  onSelectAgent,
}: {
  agents: AgentPreset[];
  activeAgent: AgentPreset | null;
  systemPrompt: string;
  onChangeSystemPrompt: (text: string) => void;
  onOpenPersona?: () => void;
  onOpenAgents?: () => void;
  onSelectAgent?: (id: string | null) => void;
}) {
  const theme = useTheme();
  const [tab, setTab] = useState<'persona' | 'agents'>('persona');

  const tabButton = (key: 'persona' | 'agents', label: string) => {
    const selected = tab === key;
    return (
      <Pressable
        key={key}
        onPress={() => setTab(key)}
        accessibilityRole="button"
        accessibilityLabel={`${label} tab`}
        accessibilityState={{ selected }}
        style={({ pressed }) => [
          styles.tab,
          {
            backgroundColor: selected ? theme.accentWash : 'transparent',
            opacity: pressed ? 0.65 : 1,
          },
        ]}
      >
        <Text
          style={[
            styles.tabText,
            { color: selected ? theme.accent : theme.inkSoft },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
      accessibilityLabel="Persona and Agents"
    >
      <View style={styles.headingRow}>
        <View style={styles.headingText}>
          <Text style={[styles.heading, { color: theme.ink }]}>
            Persona & Agents
          </Text>
          <Text style={[styles.subheading, { color: theme.inkFaint }]}>
            {tab === 'persona' ? 'System instructions' : 'Choose an agent'}
          </Text>
        </View>
        <Icon name="person" size={20} color={theme.inkSoft} />
      </View>

      <View style={styles.tabs}>
        {tabButton('persona', 'Persona')}
        {tabButton('agents', 'Agents')}
      </View>

      {tab === 'persona' ? (
        <View style={styles.tabContent}>
          <TextInput
            value={systemPrompt}
            onChangeText={onChangeSystemPrompt}
            multiline
            numberOfLines={2}
            placeholder="System instructions"
            placeholderTextColor={theme.inkFaint}
            accessibilityLabel="Homepage system instructions"
            style={[
              styles.instructions,
              {
                color: theme.ink,
                backgroundColor: theme.surfaceSunken,
                borderColor: theme.border,
              },
            ]}
          />
          {onOpenPersona ? (
            <Pressable
              onPress={onOpenPersona}
              accessibilityRole="button"
              accessibilityLabel="Open Persona settings"
              style={({ pressed }) => [
                styles.manageRow,
                { opacity: pressed ? 0.65 : 1 },
              ]}
            >
              <Text style={[styles.manageText, { color: theme.accent }]}>
                Open full editor
              </Text>
              <Icon name="chevronRight" size={15} color={theme.accent} />
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.tabContent}>
          <View style={styles.agentChoices}>
            <Pressable
              onPress={() =>
                onSelectAgent ? onSelectAgent(null) : onOpenAgents?.()
              }
              accessibilityRole="button"
              accessibilityLabel="No agent"
              accessibilityState={{ selected: !activeAgent }}
              style={({ pressed }) => [
                styles.agentChoice,
                {
                  backgroundColor: !activeAgent
                    ? theme.accentWash
                    : theme.surfaceSunken,
                  borderColor: theme.border,
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
            >
              <Text style={[styles.agentChoiceText, { color: theme.ink }]}>
                No agent
              </Text>
            </Pressable>
            {agents.map(agent => {
              const selected = activeAgent?.id === agent.id;
              return (
                <Pressable
                  key={agent.id}
                  onPress={() =>
                    onSelectAgent ? onSelectAgent(agent.id) : onOpenAgents?.()
                  }
                  accessibilityRole="button"
                  accessibilityLabel={agent.name}
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.agentChoice,
                    {
                      backgroundColor: selected
                        ? theme.accentWash
                        : theme.surfaceSunken,
                      borderColor: selected ? theme.accentBorder : theme.border,
                      opacity: pressed ? 0.65 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[styles.agentChoiceText, { color: theme.ink }]}
                    numberOfLines={1}
                  >
                    {agent.name}
                  </Text>
                  {selected ? (
                    <Icon name="check" size={13} color={theme.accent} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {onOpenAgents ? (
            <Pressable
              onPress={onOpenAgents}
              accessibilityRole="button"
              accessibilityLabel="Manage agents"
              style={({ pressed }) => [
                styles.manageRow,
                { opacity: pressed ? 0.65 : 1 },
              ]}
            >
              <Text style={[styles.manageText, { color: theme.accent }]}>
                Manage agents
              </Text>
              <Icon name="chevronRight" size={15} color={theme.accent} />
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headingText: { flex: 1, minWidth: 0 },
  heading: { ...typography.headline },
  subheading: { ...typography.caption, marginTop: 1 },
  tabs: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: { ...typography.bodySm, fontWeight: '600' },
  tabContent: { marginTop: spacing.sm },
  instructions: {
    minHeight: 48,
    maxHeight: 76,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    fontSize: 14,
    lineHeight: 19,
    textAlignVertical: 'top',
  },
  manageRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  manageText: { ...typography.bodySm, fontWeight: '600' },
  agentChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  agentChoice: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
  },
  agentChoiceText: { ...typography.bodySm, flexShrink: 1 },
});
