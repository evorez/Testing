import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ChatMessage } from '../types';
import { colors, radius, spacing } from '../theme';

export function MessageBubble({
  message,
  streaming,
}: {
  message: ChatMessage;
  streaming?: boolean;
}) {
  const isUser = message.role === 'user';
  const isTool = message.role === 'tool';

  if (isTool) {
    return (
      <View style={styles.toolWrap}>
        <View style={styles.toolHeader}>
          <View
            style={[
              styles.toolDot,
              { backgroundColor: message.isError ? colors.danger : colors.success },
            ]}
          />
          <Text style={styles.toolName}>
            {message.toolName ?? 'tool'}
            {message.isError ? ' — failed' : ''}
          </Text>
        </View>
        <Text style={styles.toolBody} selectable>
          {message.content}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.row, isUser ? styles.rowUser : styles.rowBot]}>
      <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleBot]}>
        <Text style={styles.role}>{isUser ? 'You' : 'AI'}</Text>

        {message.toolCalls?.length ? (
          <View style={styles.toolChips}>
            {message.toolCalls.map(c => (
              <View key={c.id} style={styles.chip}>
                <Text style={styles.chipText}>⚙ {c.name}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={[styles.body, isUser && styles.bodyUser]} selectable>
          {message.content}
          {streaming ? <Text style={styles.caret}>▍</Text> : null}
        </Text>

        {!isUser && message.tps ? (
          <Text style={styles.meta}>{message.tps.toFixed(1)} tok/s</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  rowUser: { alignItems: 'flex-end' },
  rowBot: { alignItems: 'flex-start' },

  bubble: {
    maxWidth: '88%',
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderWidth: 1,
  },
  bubbleUser: {
    backgroundColor: colors.user,
    borderColor: colors.border,
    borderBottomRightRadius: radius.sm,
  },
  bubbleBot: {
    backgroundColor: colors.assistant,
    borderColor: colors.borderSoft,
    borderBottomLeftRadius: radius.sm,
  },

  role: {
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.textFaint,
    marginBottom: 2,
    fontWeight: '700',
  },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  bodyUser: { color: colors.text },
  caret: { color: colors.accent },
  meta: { color: colors.textFaint, fontSize: 11, marginTop: spacing.xs },

  toolChips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.xs },
  chip: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginRight: spacing.xs,
    marginBottom: spacing.xs,
  },
  chipText: { color: colors.accent, fontSize: 12, fontWeight: '600' },

  toolWrap: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.bgElevated,
    padding: spacing.sm,
  },
  toolHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  toolDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  toolName: {
    color: colors.textDim,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  toolBody: {
    color: colors.textDim,
    fontSize: 12,
    lineHeight: 17,
    fontFamily: 'monospace',
  },
});
