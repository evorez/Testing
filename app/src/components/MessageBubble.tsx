import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  I18nManager,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
  Linking,
  type AccessibilityActionEvent,
} from 'react-native';
import type { ChatMessage, QuoteRef } from '../types';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { Markdown } from './Markdown';
import { Icon } from './Icon';
import { excerptFromSelection } from '../agent/quotes';

/**
 * Message rendering (V2 spec section 16).
 *
 * Both sides are replyable cards. The user's messages sit in a soft
 * tinted bubble at the end; assistant answers in a neutral card at
 * the start with the producing model's name on them. A card can be
 * swiped toward the reading direction, long-pressed, or acted on
 * through accessibility actions to quote it — in whole or by exact
 * text selection — and a sent quote renders inside the replying card
 * and jumps back to its source when tapped.
 *
 * What this slice deliberately is not: a permanent action row. The
 * reply actions appear only while the card's action tray is open.
 */

const SWIPE_TRIGGER = 64;

export const MessageBubble = memo(function MessageBubbleView({
  message,
  streaming,
  highlighted,
  onReply,
  onJumpToQuote,
  onBackToReply,
  onBranch,
  onAskAgent,
  onWorkbench,
  onEdit,
  onRegenerate,
  onToggleSpeak,
  speaking,
}: {
  message: ChatMessage;
  streaming?: boolean;
  /** True briefly after a jump-to-source lands on this card. */
  highlighted?: boolean;
  /**
   * Quote this message. Called with the message and no excerpt for a
   * whole-message quote, or with the exact selected substring for a
   * selection quote. Stable across renders (see ChatScreen) so the
   * memo() below holds while a reply streams in.
   */
  onReply?: (message: ChatMessage, selectionExcerpt?: string) => void;
  /** Jump to a quoted message's source (or explain why it cannot). */
  onJumpToQuote?: (quote: QuoteRef) => void;
  /**
   * Return to this user message's exact reply context: its quote and
   * its sent text are restored into the composer (V2 section 16).
   * Only offered on user messages that carry a quote.
   */
  onBackToReply?: (message: ChatMessage) => void;
  /**
   * Branch the conversation from this message (V2 section 16):
   * everything up to and including it is cloned into a new chat.
   */
  onBranch?: (message: ChatMessage) => void;
  /**
   * Hand this message alone to another agent (V2 section 28 /
   * EV-REQ-044): creates a side chat holding only this excerpt.
   */
  onAskAgent?: (message: ChatMessage) => void;
  /**
   * Open this answer in the workbench (V2 section 28): an editable
   * working copy with version history. Assistant messages only.
   */
  onWorkbench?: (message: ChatMessage) => void;
  /**
   * Edit this user message (V2 section 16): loads its text (and
   * quote) into the composer; sending replaces it and keeps the
   * previous text in the message's revision history.
   */
  onEdit?: (message: ChatMessage) => void;
  /**
   * Regenerate this assistant reply (V2 section 16). Offered by the
   * screen only on the last answer; the previous text is archived
   * into the replacement's revisions.
   */
  onRegenerate?: (message: ChatMessage) => void;
  /**
   * Read this answer aloud / stop reading (V2 section 20).
   * Assistant messages only; `speaking` marks the one currently
   * being read so its chip offers Stop.
   */
  onToggleSpeak?: (message: ChatMessage) => void;
  speaking?: boolean;
}) {
  const theme = useTheme();
  const [actionsOpen, setActionsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [selectionExcerpt, setSelectionExcerpt] = useState<string | null>(null);

  const isUser = message.role === 'user';
  const replyEnabled = !!onReply && !streaming && message.role !== 'tool';
  const rtl = I18nManager.isRTL;
  const direction = rtl ? -1 : 1;

  const offset = useRef(new Animated.Value(0)).current;
  const triggeredRef = useRef(false);

  const springBack = useCallback(() => {
    Animated.spring(offset, {
      toValue: 0,
      speed: 18,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  }, [offset]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          replyEnabled &&
          Math.abs(g.dx) > 14 &&
          Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
        onPanResponderGrant: () => {
          triggeredRef.current = false;
        },
        onPanResponderMove: (_e, g) => {
          const progress = g.dx * direction;
          // Resistance: the card follows at a little over half the
          // finger's travel, capped, so it never flies off-screen.
          const damped =
            progress > 0
              ? Math.min(progress * 0.55, 42)
              : progress * 0.25;
          offset.setValue(damped * direction);
        },
        onPanResponderRelease: (_e, g) => {
          springBack();
          if (g.dx * direction > SWIPE_TRIGGER && !triggeredRef.current) {
            triggeredRef.current = true;
            try {
              Vibration.vibrate(8);
            } catch {
              // Haptics are a nicety; some devices/emulators refuse.
            }
            onReply?.(message);
          }
        },
        onPanResponderTerminate: springBack,
      }),
    [replyEnabled, direction, offset, onReply, springBack, message],
  );

  if (message.role === 'tool') {
    return <ToolCard message={message} onReply={onReply} />;
  }

  const glyphOpacity = offset.interpolate({
    inputRange: direction > 0 ? [0, 42] : [-42, 0],
    outputRange: [0, 1],
  });

  const selectionReady = !!selectionExcerpt && selectionExcerpt.length > 0;

  const reply = (excerpt?: string) => {
    setActionsOpen(false);
    onReply?.(message, excerpt);
  };

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const action = event.nativeEvent.actionName;
    if (action === 'customReply') {
      onReply?.(message, undefined);
    } else if (action === 'customReplySelection' && selectionReady) {
      onReply?.(message, selectionExcerpt ?? undefined);
    } else if (
      action === 'customBackToReply' &&
      isUser &&
      message.quote
    ) {
      onBackToReply?.(message);
    } else if (action === 'customBranch') {
      onBranch?.(message);
    } else if (action === 'customAskAgent') {
      onAskAgent?.(message);
    } else if (action === 'customWorkbench' && !isUser) {
      onWorkbench?.(message);
    } else if (action === 'customEdit' && isUser) {
      onEdit?.(message);
    } else if (action === 'customSpeak' && !isUser) {
      onToggleSpeak?.(message);
    } else if (action === 'customRegenerate' && !isUser) {
      onRegenerate?.(message);
    }
  };

  return (
    <View style={[styles.row, isUser ? styles.rowUser : styles.rowAssistant]}>
      {replyEnabled ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.replyGlyph,
            rtl ? styles.replyGlyphRtl : styles.replyGlyphLtr,
            { opacity: glyphOpacity, backgroundColor: theme.accentWash },
          ]}
        >
          <Icon name="reply" size={16} color={theme.accent} />
        </Animated.View>
      ) : null}

      <Animated.View
        style={[
          styles.cardWrap,
          isUser ? styles.cardWrapUser : styles.cardWrapAssistant,
          { transform: [{ translateX: offset }] },
        ]}
        {...pan.panHandlers}
      >
        <Pressable
          onLongPress={replyEnabled ? () => setActionsOpen(v => !v) : undefined}
          delayLongPress={350}
          accessibilityLabel={
            replyEnabled
              ? `${isUser ? 'Your message' : 'Assistant message'}. Long press for reply actions`
              : undefined
          }
          accessibilityActions={
            replyEnabled
              ? [
                  { name: 'customReply', label: 'Reply' },
                  ...(selectionReady
                    ? [
                        {
                          name: 'customReplySelection',
                          label: 'Reply to selection',
                        },
                      ]
                    : []),
                  ...(isUser && message.quote && onBackToReply
                    ? [
                        {
                          name: 'customBackToReply',
                          label: 'Back to reply context',
                        },
                      ]
                    : []),
                  ...(onBranch
                    ? [
                        {
                          name: 'customBranch',
                          label: 'Branch from here',
                        },
                      ]
                    : []),
                  ...(onAskAgent
                    ? [
                        {
                          name: 'customAskAgent',
                          label: 'Ask another agent',
                        },
                      ]
                    : []),
                  ...(onWorkbench && !isUser
                    ? [
                        {
                          name: 'customWorkbench',
                          label: 'Open in workbench',
                        },
                      ]
                    : []),
                  ...(isUser && onEdit
                    ? [{ name: 'customEdit', label: 'Edit message' }]
                    : []),
                  ...(!isUser && onRegenerate
                    ? [{ name: 'customRegenerate', label: 'Regenerate' }]
                    : []),
                  ...(onToggleSpeak && !isUser && !streaming
                    ? [
                        {
                          name: 'customSpeak',
                          label: speaking
                            ? 'Stop reading aloud'
                            : 'Read aloud',
                        },
                      ]
                    : []),
                ]
              : undefined
          }
          onAccessibilityAction={replyEnabled ? onAccessibilityAction : undefined}
        >
          <View
            style={[
              styles.bubble,
              isUser
                ? {
                    backgroundColor: theme.userBubble,
                    borderRadius: radius.lg,
                  }
                : { backgroundColor: theme.assistantBubble },
              highlighted
                ? { borderWidth: 2, borderColor: theme.accent }
                : null,
            ]}
          >
            {message.quote ? (
              <Pressable
                onPress={() => onJumpToQuote?.(message.quote!)}
                accessibilityRole="button"
                accessibilityLabel={`Quoted ${message.quote.authorLabel}. Go to original message`}
                style={[
                  styles.quoteInset,
                  {
                    borderLeftColor: theme.accent,
                    backgroundColor: theme.surfaceSunken,
                  },
                ]}
              >
                <Text
                  style={[styles.quoteAuthor, { color: theme.accent }]}
                  numberOfLines={1}
                >
                  {message.quote.authorLabel}
                </Text>
                <Text
                  style={[styles.quoteText, { color: theme.inkSoft }]}
                  numberOfLines={2}
                >
                  {message.quote.excerpt}
                </Text>
              </Pressable>
            ) : null}

            {isUser && message.imageName ? (
              <Text
                style={[styles.editedNote, { color: theme.inkSoft }]}
                numberOfLines={1}
              >
                {`Image attached: ${message.imageName}`}
              </Text>
            ) : null}

            {isUser ? (
              <>
              {/* Read-only TextInput: RN 0.87 Text exposes no selection
                  event to JS, and a quoted selection must be byte-exact. */}
              <TextInput
                editable={false}
                multiline
                value={message.content}
                onSelectionChange={e => {
                  const sel = e.nativeEvent.selection;
                  setSelectionExcerpt(
                    excerptFromSelection(message.content, {
                      start: sel.start,
                      end: sel.end,
                    }),
                  );
                }}
                style={[
                  styles.body,
                  styles.userInputReset,
                  { color: theme.ink },
                  typography.body,
                ]}
              />
              {message.revisions?.length ? (
                <Text style={[styles.editedNote, { color: theme.inkFaint }]}>
                  Edited
                </Text>
              ) : null}
              </>
            ) : (
              <>
                {message.modelLabel ? (
                  <Text
                    style={[styles.modelLabel, { color: theme.inkFaint }]}
                    numberOfLines={1}
                  >
                    {message.modelLabel}
                  </Text>
                ) : null}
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

                <Markdown
                  text={message.content}
                  streaming={streaming}
                  onSelectionExcerpt={excerpt =>
                    setSelectionExcerpt(excerpt || null)
                  }
                />

                {message.tps || message.stopped ? (
                  <>
                    <Pressable
                      onPress={() => setStatsOpen(open => !open)}
                      disabled={!message.stats && !message.tps}
                      accessibilityRole="button"
                      accessibilityLabel="Answer statistics"
                      accessibilityState={{ expanded: statsOpen }}
                      hitSlop={6}
                    >
                      <Text style={[styles.meta, { color: theme.inkFaint }]}>
                        {[
                          message.tps
                            ? `${message.tps.toFixed(1)} tok/s${
                                message.stats?.source === 'estimated'
                                  ? ' (est.)'
                                  : ''
                              }`
                            : null,
                          message.stopped ? 'Stopped by you' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </Pressable>
                    {statsOpen && (message.stats || message.tps) ? (
                      <View style={styles.statsBox}>
                        {message.tps ? (
                          <Text
                            style={[
                              styles.meta,
                              { color: theme.inkSoft },
                            ]}
                          >
                            Speed {message.tps.toFixed(1)} tok/s
                            {message.stats?.source === 'estimated'
                              ? ' (estimated)'
                              : ''}
                          </Text>
                        ) : null}
                        <Text
                          style={[styles.meta, { color: theme.inkSoft }]}
                        >
                          {message.stats?.tokens != null
                            ? `Tokens ${message.stats.tokens}`
                            : message.stats?.source === 'estimated'
                              ? 'Tokens not reported by the provider'
                              : 'Tokens not reported by the engine'}
                        </Text>
                        {message.stats?.seconds != null ? (
                          <Text
                            style={[
                              styles.meta,
                              { color: theme.inkSoft },
                            ]}
                          >
                            {`Generated in ${message.stats.seconds.toFixed(1)}s`}
                          </Text>
                        ) : null}
                        <Text
                          style={[styles.meta, { color: theme.inkSoft }]}
                        >
                          {message.stats?.source === 'estimated'
                            ? 'Estimated from text length — this build does not read provider usage.'
                            : 'Measured on this phone from the engine’s token count.'}
                        </Text>
                      </View>
                    ) : null}
                  </>
                ) : null}
              </>
            )}
          </View>
        </Pressable>

        {actionsOpen && replyEnabled ? (
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => reply()}
              accessibilityRole="button"
              accessibilityLabel="Reply to this message"
              style={[styles.actionChip, { backgroundColor: theme.accentWash }]}
            >
              <Icon name="reply" size={14} color={theme.accent} />
              <Text style={[styles.actionText, { color: theme.accent }]}>
                Reply
              </Text>
            </Pressable>
            <Pressable
              onPress={() => selectionReady && reply(selectionExcerpt ?? undefined)}
              disabled={!selectionReady}
              accessibilityRole="button"
              accessibilityLabel="Reply to selection"
              accessibilityState={{ disabled: !selectionReady }}
              style={[
                styles.actionChip,
                { backgroundColor: theme.accentWash, opacity: selectionReady ? 1 : 0.45 },
              ]}
            >
              <Text style={[styles.actionText, { color: theme.accent }]}>
                Reply to selection
              </Text>
            </Pressable>
            {onRegenerate && !isUser ? (
              <Pressable
                onPress={() => {
                  setActionsOpen(false);
                  onRegenerate(message);
                }}
                accessibilityRole="button"
                accessibilityLabel="Regenerate this answer"
                style={[
                  styles.actionChip,
                  { backgroundColor: theme.accentWash },
                ]}
              >
                <Icon name="refresh" size={14} color={theme.accent} />
                <Text style={[styles.actionText, { color: theme.accent }]}>
                  Regenerate
                </Text>
              </Pressable>
            ) : null}
            {onAskAgent ? (
              <Pressable
                onPress={() => {
                  setActionsOpen(false);
                  onAskAgent(message);
                }}
                accessibilityRole="button"
                accessibilityLabel="Ask another agent about this message"
                style={[
                  styles.actionChip,
                  { backgroundColor: theme.accentWash },
                ]}
              >
                <Icon name="person" size={14} color={theme.accent} />
                <Text style={[styles.actionText, { color: theme.accent }]}>
                  Ask agent
                </Text>
              </Pressable>
            ) : null}
            {onWorkbench && !isUser ? (
              <Pressable
                onPress={() => {
                  setActionsOpen(false);
                  onWorkbench(message);
                }}
                accessibilityRole="button"
                accessibilityLabel="Open this answer in the workbench"
                style={[
                  styles.actionChip,
                  { backgroundColor: theme.accentWash },
                ]}
              >
                <Icon name="sliders" size={14} color={theme.accent} />
                <Text style={[styles.actionText, { color: theme.accent }]}>
                  Workbench
                </Text>
              </Pressable>
            ) : null}
            {onEdit && isUser ? (
              <Pressable
                onPress={() => {
                  setActionsOpen(false);
                  onEdit(message);
                }}
                accessibilityRole="button"
                accessibilityLabel="Edit message"
                style={[
                  styles.actionChip,
                  { backgroundColor: theme.accentWash },
                ]}
              >
                <Icon name="pencil" size={14} color={theme.accent} />
                <Text style={[styles.actionText, { color: theme.accent }]}>
                  Edit
                </Text>
              </Pressable>
            ) : null}
            {onBranch ? (
              <Pressable
                onPress={() => {
                  setActionsOpen(false);
                  onBranch(message);
                }}
                accessibilityRole="button"
                accessibilityLabel="Branch from here"
                style={[
                  styles.actionChip,
                  { backgroundColor: theme.accentWash },
                ]}
              >
                <Icon name="layers" size={14} color={theme.accent} />
                <Text style={[styles.actionText, { color: theme.accent }]}>
                  Branch
                </Text>
              </Pressable>
            ) : null}
            {onBackToReply && isUser && message.quote ? (
              <Pressable
                onPress={() => {
                  setActionsOpen(false);
                  onBackToReply(message);
                }}
                accessibilityRole="button"
                accessibilityLabel="Back to reply context"
                style={[
                  styles.actionChip,
                  { backgroundColor: theme.accentWash },
                ]}
              >
                <Icon name="reply" size={14} color={theme.accent} />
                <Text style={[styles.actionText, { color: theme.accent }]}>
                  Back to reply context
                </Text>
              </Pressable>
            ) : null}
            {onToggleSpeak && !isUser && !streaming ? (
              <Pressable
                onPress={() => {
                  onToggleSpeak(message);
                }}
                accessibilityRole="button"
                accessibilityLabel={
                  speaking ? 'Stop reading aloud' : 'Read aloud'
                }
                style={[
                  styles.actionChip,
                  { backgroundColor: theme.accentWash },
                ]}
              >
                <Icon name="speaker" size={14} color={theme.accent} />
                <Text style={[styles.actionText, { color: theme.accent }]}>
                  {speaking ? 'Stop' : 'Read aloud'}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setActionsOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Close message actions"
              style={[styles.actionChip, { backgroundColor: theme.accentWash }]}
            >
              <Icon name="close" size={14} color={theme.accent} />
            </Pressable>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
});

function ToolCard({
  message,
  onReply,
}: {
  message: ChatMessage;
  onReply?: (message: ChatMessage, selectionExcerpt?: string) => void;
}) {
  const theme = useTheme();
  const failed = message.isError;
  const [openError, setOpenError] = useState(false);
  const sourceUrl = message.toolSourceUrl;

  const openSource = () => {
    if (!sourceUrl) return;
    setOpenError(false);
    Linking.openURL(sourceUrl).catch(() => setOpenError(true));
  };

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
          {sourceUrl ? (
            <Pressable
              onPress={failed ? undefined : openSource}
              disabled={!!failed}
              accessibilityRole="button"
              accessibilityLabel={
                failed
                  ? `Source unavailable: ${sourceUrl}`
                  : `Open source: ${sourceUrl}`
              }
              accessibilityState={{ disabled: !!failed }}
              hitSlop={8}
              style={[
                styles.sourceChip,
                {
                  backgroundColor: theme.accentWash,
                  opacity: failed ? 0.55 : 1,
                },
              ]}
            >
              <Text
                style={[styles.sourceChipText, { color: theme.accent }]}
                numberOfLines={1}
              >
                {failed ? 'Source unavailable' : 'Source'}
              </Text>
            </Pressable>
          ) : null}
          {onReply ? (
            <Pressable
              onPress={() => onReply(message, undefined)}
              accessibilityRole="button"
              accessibilityLabel="Reply about this tool result"
              hitSlop={8}
              style={styles.toolReply}
            >
              <Icon name="reply" size={12} color={theme.accent} />
              <Text
                style={[styles.sourceChipText, { color: theme.accent }]}
              >
                Reply
              </Text>
            </Pressable>
          ) : null}
        </View>
        {openError ? (
          <Text style={[styles.toolStatus, { color: theme.danger }]}>
            Could not open this link.
          </Text>
        ) : null}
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

  cardWrap: { width: '100%' },
  cardWrapUser: { alignItems: 'flex-end' },
  cardWrapAssistant: { alignItems: 'flex-start' },

  replyGlyph: {
    position: 'absolute',
    top: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  replyGlyphLtr: { left: spacing.lg + 2 },
  replyGlyphRtl: { right: spacing.lg + 2 },

  bubble: {
    maxWidth: '80%',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  body: {},
  userInputReset: { padding: 0, margin: 0, backgroundColor: 'transparent' },
  editedNote: { fontSize: 11, marginTop: 2 },

  quoteInset: {
    borderLeftWidth: 3,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  quoteAuthor: { fontSize: 12, fontWeight: '700' },
  quoteText: { fontSize: 13, lineHeight: 17 },

  modelLabel: { fontSize: 11.5, fontWeight: '600', marginBottom: 2 },

  toolChips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.xs },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    marginRight: spacing.xs,
    marginBottom: spacing.xs,
  },
  chipText: { fontSize: 12, fontWeight: '500' },

  statsBox: { marginTop: 4, gap: 2 },
  meta: { fontSize: 12, marginTop: spacing.xs },

  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: 'center',
  },
  actionText: { fontSize: 13, fontWeight: '600' },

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
  sourceChip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    marginLeft: spacing.xs,
  },
  sourceChipText: { fontSize: 11.5, fontWeight: '600' },
  toolReply: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: spacing.xs,
    paddingVertical: 3,
  },
  toolStatus: { fontSize: 12, fontWeight: '500', marginLeft: spacing.sm },
  toolBody: {},
});
