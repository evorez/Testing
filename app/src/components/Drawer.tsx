import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { glassPanel, radius, spacing, typography } from '../theme';
import { BrandMark } from './BrandMark';
import { evorezColors } from './EvorezUI';
import { Icon } from './Icon';

/** Grows a small control's touch target to 48dp without changing its size. */
const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

export type Conversation = {
  id: string;
  title: string;
  updatedAt: number;
  /** True when this chat branched from an earlier message. */
  branch?: boolean;
  /** Project this chat is filed under, when any. */
  projectId?: string;
};

/**
 * Conversation drawer.
 *
 * On a phone this is a full-screen sheet; on a tablet (or landscape) it's a
 * permanent sidebar. ChatGPT does the same thing — the layout responds to
 * available width rather than the device being a tablet.
 *
 * The sidebar is Evorez Ai's: a soft grey panel, the wordmark at the
 * top, a single prominent "New chat" action, and then a quiet list of
 * conversations. Nothing is coloured; the selected row is marked by a
 * wash of ink rather than by a blue tint.
 */
export function Drawer({
  visible,
  conversations,
  activeId,
  onSelect,
  onClose,
  onNewChat,
  onDelete,
  onQuoteFromConversation,
  onExportConversation,
  projects = [],
  onCreateProject,
  onDeleteProject,
  onMoveToProject,
  onOpenImages,
  onOpenModels,
  onOpenSettings,
  onQuickPrompt,
}: {
  visible: boolean;
  conversations: Conversation[];
  activeId?: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  onNewChat: () => void;
  onDelete?: (id: string) => void;
  /** Quote a message from this conversation into the current chat. */
  onQuoteFromConversation?: (id: string) => void;
  /** Export this conversation as a Markdown file on the device. */
  onExportConversation?: (id: string) => void;
  /** Named groups chats can be filed into (V2 section 16). */
  projects?: { id: string; name: string }[];
  onCreateProject?: (name: string) => boolean;
  onDeleteProject?: (id: string) => void;
  onMoveToProject?: (conversationId: string, projectId: string | null) => void;
  /** Open the image attachment picker from the reference drawer. */
  onOpenImages?: () => void;
  /** Open the Models section from the drawer. */
  onOpenModels?: () => void;
  /** Open Settings, optionally directly at Persona or Agents. */
  onOpenSettings?: (focus?: 'persona' | 'agents') => void;
  /** Start a chat with a useful first prompt when history is empty. */
  onQuickPrompt?: (text: string) => void;
}) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const wide = width >= 760;

  // Title search over the conversation list (V2 section 24) and
  // the project filter (V2 section 16) compose: both apply.
  const [query, setQuery] = useState('');
  // null = all chats; 'unfiled' = only chats in no project.
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [toolsOpen, setToolsOpen] = useState(false);
  const colors = evorezColors(theme);
  useEffect(() => {
    if (!visible) setToolsOpen(false);
  }, [visible]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter(c => {
      if (projectFilter === 'unfiled' && c.projectId) return false;
      if (
        projectFilter !== null &&
        projectFilter !== 'unfiled' &&
        c.projectId !== projectFilter
      ) {
        return false;
      }
      return !q || c.title.toLowerCase().includes(q);
    });
  }, [conversations, query, projectFilter]);

  const projectNameFor = (id?: string) =>
    id ? projects.find(p => p.id === id)?.name : undefined;

  /** Cycle a chat: unfiled → each project → unfiled. */
  const cycleProject = (conversationId: string, current?: string) => {
    if (!onMoveToProject || projects.length === 0) return;
    const ids = projects.map(p => p.id);
    const at = current ? ids.indexOf(current) : -1;
    const next = at + 1 < ids.length ? ids[at + 1] : null;
    onMoveToProject(conversationId, next);
  };

  const content = (
    <View
      style={[
        styles.panel,
        theme.glass
          ? {
              ...glassPanel(theme, 0),
              backgroundColor: theme.drawer,
              borderRightColor: theme.glassEdge,
            }
          : {
              backgroundColor: theme.drawer,
              borderRightColor: theme.border,
            },
        {
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.md,
          width: wide ? 280 : Math.min(width * 0.86, 340),
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.brandRow}>
          <BrandMark size={30} color={colors.ink} />
          <Text style={[styles.brand, { color: colors.ink }, typography.title3]}>
            Evorez Ai
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setToolsOpen(true)}
            hitSlop={12}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Chat tools"
          >
            <Icon name="sliders" size={19} color={colors.secondary} />
          </Pressable>
          {!wide ? (
            <Pressable
              onPress={onClose}
              hitSlop={12}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close menu"
            >
              <Icon name="close" size={22} color={colors.ink} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {onOpenImages ? (
        <Pressable
          onPress={onOpenImages}
          style={styles.referenceRow}
          accessibilityRole="button"
          accessibilityLabel="Images"
        >
          <Icon name="image" size={23} color={colors.ink} />
          <Text style={[styles.referenceRowText, { color: colors.ink }]}>
            Images
          </Text>
        </Pressable>
      ) : null}

      {onOpenModels ? (
        <Pressable
          onPress={onOpenModels}
          style={styles.referenceRow}
          accessibilityRole="button"
          accessibilityLabel="Models"
        >
          <Icon name="layers" size={23} color={colors.ink} />
          <Text style={[styles.referenceRowText, { color: colors.ink }]}>
            Models
          </Text>
        </Pressable>
      ) : null}

      {onOpenSettings ? (
        <Pressable
          onPress={() => onOpenSettings('agents')}
          style={styles.referenceRow}
          accessibilityRole="button"
          accessibilityLabel="Agents"
        >
          <Icon name="sparkle" size={23} color={colors.ink} />
          <Text style={[styles.referenceRowText, { color: colors.ink }]}>
            Agents
          </Text>
        </Pressable>
      ) : null}

      <View
        style={[
          styles.advancedTools,
          { backgroundColor: colors.field },
          !toolsOpen && styles.advancedToolsHidden,
        ]}
      >
        <Pressable
          onPress={() => setToolsOpen(false)}
          accessibilityRole="button"
          accessibilityLabel="Close chat tools"
          style={styles.closeTools}
        >
          <Text style={[styles.closeToolsText, { color: colors.ink }]}>
            Close chat tools
          </Text>
        </Pressable>
        <Text style={[styles.sectionLabel, { color: colors.secondary }]}>
          Conversations
        </Text>
      <Pressable
        onPress={onNewChat}
        style={[styles.newChat, { backgroundColor: theme.accentFill }]}
        accessibilityRole="button"
        accessibilityLabel="New chat"
        hitSlop={TOUCH_SLOP}
      >
        <Icon name="pencil" size={16} color={theme.onAccent} />
        <Text style={[styles.newChatText, { color: theme.onAccent }]}>New chat</Text>
      </Pressable>

      <View
        style={[
          styles.searchBox,
          { borderColor: theme.border, backgroundColor: theme.surface },
        ]}
      >
        <Icon name="search" size={15} color={theme.inkSoft} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search chats"
          placeholderTextColor={theme.inkFaint}
          accessibilityLabel="Search chats"
          autoCorrect={false}
          autoCapitalize="none"
          style={[styles.searchInput, { color: theme.ink }]}
        />
        {query ? (
          <Pressable
            onPress={() => setQuery('')}
            accessibilityRole="button"
            accessibilityLabel="Clear chat search"
            hitSlop={8}
          >
            <Icon name="close" size={14} color={theme.inkSoft} />
          </Pressable>
        ) : null}
      </View>

      {onCreateProject ? (
        <View style={styles.projectRow}>
          <Pressable
            onPress={() => setProjectFilter(null)}
            accessibilityRole="button"
            accessibilityLabel="All chats"
            accessibilityState={{ selected: projectFilter === null }}
            style={[
              styles.projectChip,
              {
                borderColor: theme.border,
                backgroundColor:
                  projectFilter === null ? theme.accentWash : theme.surface,
              },
            ]}
          >
            <Text style={[styles.projectChipText, { color: theme.ink }]}>
              All
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setProjectFilter('unfiled')}
            accessibilityRole="button"
            accessibilityLabel="Unfiled chats"
            accessibilityState={{ selected: projectFilter === 'unfiled' }}
            style={[
              styles.projectChip,
              {
                borderColor: theme.border,
                backgroundColor:
                  projectFilter === 'unfiled'
                    ? theme.accentWash
                    : theme.surface,
              },
            ]}
          >
            <Text style={[styles.projectChipText, { color: theme.ink }]}>
              Unfiled
            </Text>
          </Pressable>
          {projects.map(p => (
            <Pressable
              key={p.id}
              onPress={() => setProjectFilter(p.id)}
              onLongPress={() => {
                onDeleteProject?.(p.id);
                if (projectFilter === p.id) setProjectFilter(null);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Chats in ${p.name}. Long press to delete project`}
              accessibilityState={{ selected: projectFilter === p.id }}
              style={[
                styles.projectChip,
                {
                  borderColor: theme.border,
                  backgroundColor:
                    projectFilter === p.id
                      ? theme.accentWash
                      : theme.surface,
                },
              ]}
            >
              <Text style={[styles.projectChipText, { color: theme.ink }]}>
                {p.name}
              </Text>
            </Pressable>
          ))}
          {creatingProject ? (
            <View
              style={[
                styles.projectNameBox,
                { borderColor: theme.border, backgroundColor: theme.surface },
              ]}
            >
              <TextInput
                value={newProjectName}
                onChangeText={setNewProjectName}
                placeholder="Project name"
                placeholderTextColor={theme.inkFaint}
                accessibilityLabel="New project name"
                autoCorrect={false}
                style={[styles.projectNameInput, { color: theme.ink }]}
                onSubmitEditing={() => {
                  if (onCreateProject(newProjectName)) {
                    setNewProjectName('');
                    setCreatingProject(false);
                  }
                }}
              />
              <Pressable
                onPress={() => {
                  if (onCreateProject(newProjectName)) {
                    setNewProjectName('');
                    setCreatingProject(false);
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel="Create project"
                hitSlop={8}
              >
                <Icon name="plus" size={14} color={theme.inkSoft} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setCreatingProject(true)}
              accessibilityRole="button"
              accessibilityLabel="New project"
              style={[
                styles.projectChip,
                { borderColor: theme.border, backgroundColor: theme.surface },
              ]}
            >
              <Icon name="plus" size={12} color={theme.inkSoft} />
              <Text style={[styles.projectChipText, { color: theme.inkSoft }]}>
                Project
              </Text>
            </Pressable>
          )}
        </View>
      ) : null}

      </View>

      <Text style={[styles.historyLabel, { color: colors.secondary }]}>
        History
      </Text>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length === 0 ? (
          <>
            <Text style={[styles.empty, { color: colors.secondary }]}>
              {query.trim()
                ? `No chats match “${query.trim()}”.`
                : projectFilter === 'unfiled'
                  ? 'Every chat is filed in a project.'
                  : projectFilter
                    ? `No chats are filed under “${projectNameFor(projectFilter) ?? 'that project'}” yet.`
                    : 'Your conversations will appear here.'}
            </Text>
            {!query.trim() && !projectFilter && onQuickPrompt ? (
              <Pressable
                onPress={() => onQuickPrompt('Kya haal hai')}
                accessibilityRole="button"
                accessibilityLabel="Start chat: Kya haal hai"
                style={[styles.item, styles.quickPrompt, { backgroundColor: colors.field }]}
              >
                <Text style={[styles.itemText, { color: colors.ink }]}>
                  Kya haal hai
                </Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          filtered.map(conversation => {
            const active = conversation.id === activeId;
            return (
              <Pressable
                key={conversation.id}
                onPress={() => onSelect(conversation.id)}
                accessibilityRole="button"
                accessibilityLabel={conversation.title}
                accessibilityState={{ selected: active }}
                style={[
                  styles.item,
                  active && { backgroundColor: colors.field },
                ]}
                hitSlop={TOUCH_SLOP}
              >
                <Icon
                  name="chat"
                  size={14}
                  color={active ? theme.ink : theme.inkFaint}
                />
                <Text
                  style={[
                    styles.itemText,
                    { color: active ? colors.ink : colors.secondary },
                    typography.bodySm,
                    active && styles.itemTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {conversation.title}
                </Text>
                {projectNameFor(conversation.projectId) ? (
                  <Text
                    style={[styles.branchTag, { color: theme.accent }]}
                  >
                    {projectNameFor(conversation.projectId)}
                  </Text>
                ) : null}
                {onMoveToProject && projects.length > 0 ? (
                  <Pressable
                    onPress={() =>
                      cycleProject(conversation.id, conversation.projectId)
                    }
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${conversation.title} to a project`}
                    style={styles.quoteButton}
                  >
                    <Icon name="layers" size={13} color={theme.inkFaint} />
                  </Pressable>
                ) : null}
                {conversation.branch ? (
                  <Text
                    style={[styles.branchTag, { color: theme.inkFaint }]}
                  >
                    branch
                  </Text>
                ) : null}
                {onExportConversation ? (
                  <Pressable
                    onPress={() => onExportConversation(conversation.id)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Export ${conversation.title}`}
                    style={styles.quoteButton}
                  >
                    <Icon name="download" size={13} color={theme.inkFaint} />
                  </Pressable>
                ) : null}
                {onQuoteFromConversation ? (
                  <Pressable
                    onPress={() => onQuoteFromConversation(conversation.id)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Quote from ${conversation.title}`}
                    style={styles.quoteButton}
                  >
                    <Icon name="reply" size={13} color={theme.inkFaint} />
                  </Pressable>
                ) : null}
                {onDelete ? (
                  <Pressable
                    onPress={() => onDelete(conversation.id)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${conversation.title}`}
                  >
                    <Icon name="close" size={13} color={theme.inkFaint} />
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })
        )}
      </ScrollView>
      {onOpenSettings ? (
        <Pressable
          onPress={() => onOpenSettings()}
          style={[styles.settingsRow, { borderTopColor: theme.border }]}
          accessibilityRole="button"
          accessibilityLabel="Settings"
        >
          <Icon name="sliders" size={23} color={colors.ink} />
          <Text style={[styles.referenceRowText, { color: colors.ink }]}>
            Settings
          </Text>
        </Pressable>
      ) : null}
    </View>
  );

  if (wide) {
    return content;
  }

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropFill} onPress={onClose} />
        {content}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, flexDirection: 'row' },
  backdropFill: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: { borderRightWidth: 1, paddingHorizontal: spacing.md },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.xl,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  advancedTools: {
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.lg,
  },
  advancedToolsHidden: { display: 'none' },
  closeTools: { alignSelf: 'flex-end', padding: spacing.xs },
  closeToolsText: { fontSize: 13, fontWeight: '600' },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brand: { letterSpacing: -0.2 },
  closeButton: { padding: spacing.xs },

  newChat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.xl,
    minHeight: 36,
  },
  newChatText: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 40,
    marginBottom: spacing.md,
  },
  searchInput: { flex: 1, fontSize: 14.5, paddingVertical: spacing.xs },

  referenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.lg,
  },
  referenceRowText: { fontSize: 18, fontWeight: '400' },
  historyLabel: {
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },

  sectionLabel: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.3,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.sm,
  },

  list: { flex: 1 },
  listContent: { paddingBottom: spacing.lg },
  empty: { fontSize: 12.5, paddingHorizontal: spacing.sm, lineHeight: 18 },

  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    minHeight: 56,
  },
  quickPrompt: { marginTop: spacing.sm },
  itemText: { flex: 1, fontSize: 17, lineHeight: 23 },
  branchTag: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.4 },
  projectRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
  projectChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: radius.pill ?? 999, paddingHorizontal: spacing.sm, paddingVertical: 5 },
  projectChipText: { fontSize: 12, fontWeight: '600' },
  projectNameBox: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  projectNameInput: { fontSize: 12, minWidth: 90, paddingVertical: 2 },
  quoteButton: { padding: spacing.xs },
  itemTextActive: { fontWeight: '500' },
});
