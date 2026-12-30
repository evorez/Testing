import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { glassPanel, radius, spacing, typography } from '../theme';
import type { AgentPreset } from '../store/agents';
import { Icon } from './Icon';
import { AssistantAvatar } from './AssistantAvatar';

/**
 * A compact assistant selector for the empty chat state.
 *
 * The old card was a second persona editor: it exposed the raw system
 * prompt and made the homepage needlessly tall. This control only chooses
 * an assistant. Persona and agent editing stay in their dedicated Settings
 * destinations, and no instruction text is rendered here.
 */
export function PersonaAgentsCard({
  agents,
  activeAgent,
  agentUnavailable,
  onOpenPersona,
  onOpenAgents,
  onSelectAgent,
  toolsLabel,
  onPressTools,
}: {
  agents: AgentPreset[];
  activeAgent: AgentPreset | null;
  /** The saved binding points to a deleted or otherwise unavailable agent. */
  agentUnavailable?: boolean;
  /** Retained for callers from the previous editor API. Instructions are
   * deliberately not displayed or edited by this compact selector. */
  systemPrompt?: string;
  onChangeSystemPrompt?: (text: string) => void;
  onOpenPersona?: () => void;
  onOpenAgents?: () => void;
  onSelectAgent?: (id: string | null) => void;
  /** Per-reply network tools stay in this explicit assistant sheet. */
  toolsLabel?: string;
  onPressTools?: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const selectedName = agentUnavailable
    ? 'Agent unavailable'
    : (activeAgent?.name ?? 'Default assistant');
  const selectedDescription = agentUnavailable
    ? 'Choose a replacement; this chat and its messages are preserved.'
    : (activeAgent?.description ??
      'Plain chat with your current settings');

  const choose = (id: string | null) => {
    if (onSelectAgent) onSelectAgent(id);
    else if (id === null) onOpenAgents?.();
    else onOpenAgents?.();
    setOpen(false);
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Choose assistant"
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            opacity: pressed ? 0.72 : 1,
          },
          theme.glass ? glassPanel(theme, radius.lg) : null,
        ]}
      >
        <AssistantAvatar
          agent={activeAgent}
          size={42}
          backgroundColor={theme.surfaceSunken}
          color={theme.accent}
        />
        <View style={styles.cardText}>
          <Text style={[styles.eyebrow, { color: theme.inkFaint }]}>
            ASSISTANT
          </Text>
          <Text style={[styles.name, { color: theme.ink }]} numberOfLines={1}>
            {selectedName}
          </Text>
          <Text
            style={[styles.description, { color: theme.inkSoft }]}
            numberOfLines={1}
          >
            {selectedDescription}
          </Text>
        </View>
        <Icon name="chevronDown" size={17} color={theme.inkSoft} />
      </Pressable>

      <Modal
        visible={open}
        animationType="slide"
        transparent
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={styles.backdropFill}
            onPress={() => setOpen(false)}
            accessibilityLabel="Close assistant selector"
          />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.surfaceRaised,
                paddingBottom: insets.bottom + spacing.md,
              },
              theme.glass ? glassPanel(theme, radius.xxl) : null,
            ]}
          >
            <View style={styles.grabber}>
              <View style={[styles.grabberBar, { backgroundColor: theme.inkFaint }]} />
            </View>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={[styles.sheetTitle, { color: theme.ink }]}>
                  Choose an assistant
                </Text>
                <Text style={[styles.sheetSubtitle, { color: theme.inkSoft }]}>
                  Each assistant keeps its own instructions and settings.
                </Text>
              </View>
              <Pressable
                onPress={() => setOpen(false)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Close assistant selector"
                style={styles.close}
              >
                <Icon name="close" size={22} color={theme.inkSoft} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.choices}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <AssistantChoice
                agent={null}
                selected={!activeAgent && !agentUnavailable}
                onPress={() => choose(null)}
              />
              {agents.map(agent => (
                <AssistantChoice
                  key={agent.id}
                  agent={agent}
                  selected={activeAgent?.id === agent.id}
                  onPress={() => choose(agent.id)}
                />
              ))}
            </ScrollView>

            {onPressTools ? (
              <Pressable
                onPress={onPressTools}
                accessibilityRole="button"
                accessibilityLabel={`Tools: ${toolsLabel ?? 'off'}. Toggle tools`}
                accessibilityState={{ selected: toolsLabel === 'on' }}
                style={[styles.toolsRow, { borderColor: theme.border }]}
              >
                <View style={styles.toolsText}>
                  <Text style={[styles.choiceName, { color: theme.ink }]}>
                    Network tools for this reply
                  </Text>
                  <Text
                    style={[styles.choiceDescription, { color: theme.inkSoft }]}
                  >
                    {toolsLabel === 'on'
                      ? 'Allowed by the global and assistant permissions.'
                      : 'Off for this reply; permissions remain unchanged.'}
                  </Text>
                </View>
                <Text style={[styles.manageText, { color: theme.accent }]}>
                  {toolsLabel === 'on' ? 'On' : 'Off'}
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.manageRow}>
              {onOpenPersona ? (
                <Pressable
                  onPress={() => {
                    setOpen(false);
                    onOpenPersona();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Open Persona settings"
                  style={styles.manageButton}
                >
                  <Text style={[styles.manageText, { color: theme.accent }]}>
                    Persona settings
                  </Text>
                  <Icon name="chevronRight" size={15} color={theme.accent} />
                </Pressable>
              ) : null}
              {onOpenAgents ? (
                <Pressable
                  onPress={() => {
                    setOpen(false);
                    onOpenAgents();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Manage agents"
                  style={styles.manageButton}
                >
                  <Text style={[styles.manageText, { color: theme.accent }]}>
                    Manage agents
                  </Text>
                  <Icon name="chevronRight" size={15} color={theme.accent} />
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

function AssistantChoice({
  agent,
  selected,
  onPress,
}: {
  agent: AgentPreset | null;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const name = agent?.name ?? 'Default';
  const description =
    agent?.description ?? 'Use the current persona and chat settings';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={agent ? agent.name : 'No agent'}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: selected ? theme.accentWash : 'transparent',
          borderColor: selected ? theme.accentBorder : theme.border,
          opacity: pressed ? 0.65 : 1,
        },
      ]}
    >
      <AssistantAvatar
        agent={agent}
        size={38}
        backgroundColor={theme.surfaceSunken}
        color={theme.accent}
      />
      <View style={styles.choiceText}>
        <Text style={[styles.choiceName, { color: theme.ink }]}>{name}</Text>
        <Text
          style={[styles.choiceDescription, { color: theme.inkSoft }]}
          numberOfLines={2}
        >
          {description}
        </Text>
      </View>
      {selected ? <Icon name="check" size={18} color={theme.accent} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 76,
  },
  cardText: { flex: 1, minWidth: 0 },
  eyebrow: { ...typography.caption2, letterSpacing: 0.8, fontWeight: '600' },
  name: { ...typography.headline, marginTop: 1 },
  description: { ...typography.caption, marginTop: 1 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.42)' },
  backdropFill: { ...StyleSheet.absoluteFill },
  sheet: {
    maxHeight: '82%',
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  grabber: { alignItems: 'center', paddingVertical: spacing.xs },
  grabberBar: { width: 38, height: 4, borderRadius: 2, opacity: 0.45 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.sm },
  sheetTitle: { ...typography.title2 },
  sheetSubtitle: { ...typography.caption, marginTop: 3, maxWidth: 290 },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  choices: { flexGrow: 0 },
  choice: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    marginBottom: spacing.xs,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  choiceText: { flex: 1, minWidth: 0 },
  choiceName: { ...typography.body, fontWeight: '600' },
  choiceDescription: { ...typography.caption, marginTop: 2 },
  toolsRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toolsText: { flex: 1, minWidth: 0 },
  manageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingTop: spacing.sm },
  manageButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  manageText: { ...typography.bodySm, fontWeight: '600' },
});
