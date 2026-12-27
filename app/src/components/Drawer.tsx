import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';

export type Conversation = {
  id: string;
  title: string;
  updatedAt: number;
};

/**
 * Conversation drawer.
 *
 * On a phone this is a full-screen sheet; on a tablet (or landscape) it's a
 * permanent sidebar. Claude does the same thing — the layout responds to
 * available width rather than the device being a tablet.
 */
export function Drawer({
  visible,
  conversations,
  activeId,
  onSelect,
  onClose,
  onNewChat,
  onDelete,
}: {
  visible: boolean;
  conversations: Conversation[];
  activeId?: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  onNewChat: () => void;
  onDelete?: (id: string) => void;
}) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const wide = width >= 760;

  const content = (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: theme.surface,
          borderRightColor: theme.border,
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.md,
          width: wide ? 300 : Math.min(width * 0.86, 340),
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.brand, { color: theme.ink }, typography.title]}>
          Evorez Ai
        </Text>
        {!wide ? (
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={[styles.close, { color: theme.inkFaint }]}>✕</Text>
          </Pressable>
        ) : null}
      </View>

      <Pressable
        onPress={onNewChat}
        style={[
          styles.newChat,
          { borderColor: theme.border, backgroundColor: theme.surfaceRaised },
        ]}
      >
        <Text style={[styles.newChatText, { color: theme.accent }]}>
          + New chat
        </Text>
      </Pressable>

      <Text style={[styles.sectionLabel, { color: theme.inkFaint }]}>
        CONVERSATIONS
      </Text>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {conversations.length === 0 ? (
          <Text style={[styles.empty, { color: theme.inkFaint }]}>
            Your conversations will appear here.
          </Text>
        ) : (
          conversations.map(conversation => {
            const active = conversation.id === activeId;
            return (
              <Pressable
                key={conversation.id}
                onPress={() => onSelect(conversation.id)}
                style={[
                  styles.item,
                  active && { backgroundColor: theme.accentWash },
                ]}
              >
                <Text
                  style={[
                    styles.itemText,
                    { color: active ? theme.accent : theme.inkSoft },
                    typography.bodySm,
                  ]}
                  numberOfLines={1}
                >
                  {conversation.title}
                </Text>
                {onDelete ? (
                  <Pressable
                    onPress={() => onDelete(conversation.id)}
                    hitSlop={10}
                  >
                    <Text style={[styles.delete, { color: theme.inkFaint }]}>
                      ✕
                    </Text>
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
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.lg,
  },
  brand: {},
  close: { fontSize: 16, paddingHorizontal: spacing.sm },

  newChat: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 2,
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  newChatText: { fontSize: 13.5, fontWeight: '700' },

  sectionLabel: {
    fontSize: 10.5,
    letterSpacing: 1,
    fontWeight: '700',
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.sm,
  },

  list: { flex: 1 },
  listContent: { paddingBottom: spacing.lg },
  empty: { fontSize: 12.5, paddingHorizontal: spacing.sm, lineHeight: 18 },

  item: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 1,
    paddingHorizontal: spacing.sm,
    marginBottom: 2,
  },
  itemText: { flex: 1 },
  delete: { fontSize: 12, paddingHorizontal: spacing.sm },
});
