import React, { useMemo, useState } from 'react';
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
import { BrandTile } from './BrandMark';
import { Icon } from './Icon';

/** Grows a small control's touch target to 48dp without changing its size. */
const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

export type Conversation = {
  id: string;
  title: string;
  updatedAt: number;
  /** True when this chat branched from an earlier message. */
  branch?: boolean;
};

/**
 * Conversation drawer.
 *
 * On a phone this is a full-screen sheet; on a tablet (or landscape) it's a
 * permanent sidebar. ChatGPT does the same thing — the layout responds to
 * available width rather than the device being a tablet.
 *
 * The sidebar is Atomic Chat's: a soft grey panel, the wordmark at the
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
}) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const wide = width >= 760;

  // Title search over the conversation list (V2 section 24).
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(c => c.title.toLowerCase().includes(q));
  }, [conversations, query]);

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
          <BrandTile
            size={28}
            background={theme.accentFill}
            color={theme.onAccent}
          />
          <Text style={[styles.brand, { color: theme.ink }, typography.title3]}>
            Evorez Ai
          </Text>
        </View>
        {!wide ? (
          <Pressable
            onPress={onClose}
            hitSlop={12}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
          >
            <Icon name="close" size={20} color={theme.inkSoft} />
          </Pressable>
        ) : null}
      </View>

      <Pressable
        onPress={onNewChat}
        style={styles.newChat}
        accessibilityRole="button"
        accessibilityLabel="New chat"
        hitSlop={TOUCH_SLOP}
      >
        <Icon name="pencil" size={16} color={theme.ink} />
        <Text style={[styles.newChatText, { color: theme.ink }]}>New chat</Text>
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

      <Text style={[styles.sectionLabel, { color: theme.inkFaint }]}>
        Conversations
      </Text>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length === 0 ? (
          <Text style={[styles.empty, { color: theme.inkFaint }]}>
            {query.trim()
              ? `No chats match “${query.trim()}”.`
              : 'Your conversations will appear here.'}
          </Text>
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
                  active && { backgroundColor: theme.accentWash },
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
                    { color: active ? theme.ink : theme.inkSoft },
                    typography.bodySm,
                    active && styles.itemTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {conversation.title}
                </Text>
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
    marginBottom: spacing.lg,
  },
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
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginBottom: 2,
    minHeight: 36,
  },
  itemText: { flex: 1, fontSize: 13, lineHeight: 18 },
  branchTag: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.4 },
  quoteButton: { padding: spacing.xs },
  itemTextActive: { fontWeight: '500' },
});
