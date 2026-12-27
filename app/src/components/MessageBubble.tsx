import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ChatMessage } from '../types';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { Markdown } from './Markdown';

/**
 * Message rendering.
 *
 * The model's answer sits directly on the canvas with no bubble and runs
 * the full width of the thread — the conversation reads as a document,
 * not a chat log. What the user said gets a soft bubble, so the two sides
 * stay legible without heavy chrome.
 *
 * The bubble is Atomic Chat's shape: 16px corners all round, 12px of
 * padding vertically and 16px horizontally, right-aligned, and never
 * wider than 80% of the thread.
 */
export const MessageBubble = memo(function MessageBubbleView({
  message,
  streaming,
}: {
  message: ChatMessage;
  streaming?: boolean;
}) {
  const theme = useTheme();

  if (message.role === 'tool') {
    return <ToolCard message={message} />;
  }

  const isUser = message.role === 'user';

  return (
    <View style={[styles.row, isUser ? styles.rowUser : styles.rowAssistant]}>
      <View
        style={[
          styles.bubble,
          isUser
            ? {
                backgroundColor: theme.userBubble,
                borderRadius: radius.lg,
              }
            : { backgroundColor: theme.assistantBubble },
        ]}
      >
        {isUser ? (
          <Text style={[styles.body, { color: theme.ink }, typography.body]} selectable>
            {message.content}
          </Text>
        ) : (
          <>
            {message.toolCalls?.length ? (
              <View style={styles.toolChips}>
                {message.toolCalls.map(call => (
                  <View
                    key={call.id}
                    style={[
                      styles.chip,
                      { backgroundColor: theme.accentWash },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: theme.accent }]}>
                      {call.name}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <Markdown text={message.content} streaming={streaming} />

            {message.tps ? (
              <Text style={[styles.meta, { color: theme.inkFaint }]}>
                {message.tps.toFixed(1)} tok/s
              </Text>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
});

function ToolCard({ message }: { message: ChatMessage }) {
  const theme = useTheme();
  const failed = message.isError;

  return (
    <View style={styles.toolWrap}>
      <View
        style={[
          styles.toolCard,
          {
            backgroundColor: theme.toolSurface,
            borderColor: failed ? theme.danger : theme.toolBorder,
          },
        ]}
      >
        <View style={styles.toolHeader}>
          <View
            style={[
              styles.toolDot,
              { backgroundColor: failed ? theme.danger : theme.success },
            ]}
          />
          <Text style={[styles.toolName, { color: theme.inkSoft }]}>
            {message.toolName ?? 'tool'}
          </Text>
          {failed ? (
            <Text style={[styles.toolStatus, { color: theme.danger }]}>
              failed
            </Text>
          ) : null}
        </View>
        <Text
          style={[
            styles.toolBody,
            { color: theme.inkFaint },
            typography.monoSm,
          ]}
          selectable
        >
          {message.content}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg, marginBottom: spacing.xl },
  rowUser: { alignItems: 'flex-end' },
  rowAssistant: { alignItems: 'flex-start' },

  bubble: {
    maxWidth: '80%',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  body: {},

  toolChips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.xs },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    marginRight: spacing.xs,
    marginBottom: spacing.xs,
  },
  chipText: { fontSize: 12, fontWeight: '500' },

  meta: { fontSize: 12, marginTop: spacing.xs },

  toolWrap: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  toolCard: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
  },
  toolHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  toolDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  toolName: { fontSize: 12, fontWeight: '500', letterSpacing: 0.2 },
  toolStatus: { fontSize: 12, fontWeight: '500', marginLeft: spacing.sm },
  toolBody: {},
});
