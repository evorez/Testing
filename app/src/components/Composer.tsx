import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { glassBar, radius, spacing } from '../theme';
import { Icon } from './Icon';
import type { QuoteRef } from '../types';

/**
 * The composer.
 *
 * The text field is the point of this screen, so it is sized like the
 * real thing: 17-point type on a 44-point line, growing to six lines
 * before it scrolls. The buttons around it are 38 points across and
 * carry a 44-point touch target, which is what makes them easy to hit
 * without making them look like buttons on a poster.
 *
 * The model picker sits in the row underneath rather than above the
 * field, because a model is a choice about this message, not about the
 * screen.
 */

/**
 * The buttons are drawn 38dp across, but the *target* has to be 44dp on
 * both platforms. hitSlop grows the target without changing how it
 * looks.
 */
const TOUCH_SLOP = { top: 6, bottom: 6, left: 6, right: 6 };

/** The visible size of the round buttons. */
const CIRCLE = 38;

export function Composer({
  value,
  onChangeText,
  onSend,
  onStop,
  busy,
  disabled,
  placeholder,
  modelLabel,
  onPressModel,
  modeLabel,
  onPressMode,
  onPressPlan,
  planLabel,
  onPause,
  toolsLabel,
  onPressTools,
  overrideLabel,
  onClearOverride,
  onPressAt,
  micActive,
  onPressMic,
  imageName,
  onPressAttachImage,
  onRemoveImage,
  onPressNewChat,
  canStop,
  cloudProvider,
  quote,
  onRemoveQuote,
  onPressQuote,
  editing,
  onCancelEdit,
  inputRef,
}: {
  value: string;
  onChangeText: (t: string) => void;
  onSend: () => void;
  onStop?: () => void;
  busy: boolean;
  disabled?: boolean;
  placeholder: string;
  modelLabel?: string;
  onPressModel?: () => void;
  /** Current chat mode label (V2 section 13), e.g. "Agent". */
  modeLabel?: string;
  /** Tap the mode chip to change mode. */
  onPressMode?: () => void;
  /** Open the editable plan/action-log/checkpoint panel. */
  onPressPlan?: () => void;
  planLabel?: string;
  /** Request a cooperative pause of the active local agent turn. */
  onPause?: () => void;
  /** Optional tools tray action; network access remains independently gated. */
  toolsLabel?: string;
  onPressTools?: () => void;
  /** A model selected for this reply only, rather than the saved default. */
  overrideLabel?: string;
  onClearOverride?: () => void;
  /** Insert the composer's model-mention shortcut. */
  onPressAt?: () => void;
  /** Dictation is listening (explicit tap started it). */
  micActive?: boolean;
  /** Start/stop dictation. Transcript lands in the draft only. */
  onPressMic?: () => void;
  /** Attached image's file name (V2 section 20), shown as a chip. */
  imageName?: string | null;
  /** Attach an image (camera / photo library choice lives here). */
  onPressAttachImage?: () => void;
  /** Drop the attachment without sending. */
  onRemoveImage?: () => void;
  onPressNewChat?: () => void;
  canStop?: boolean;
  /**
   * The provider a cloud model runs on.
   *
   * When this is set, the message leaves the phone, and the composer
   * says so. A person who believes everything stays on the device
   * should never be wrong about that.
   */
  cloudProvider?: string;
  /** The quoted excerpt this draft replies to, shown above the field. */
  quote?: QuoteRef | null;
  /** Remove the quote without touching the typed draft. */
  onRemoveQuote?: () => void;
  /** Tap the quote chip to jump to its source message. */
  onPressQuote?: () => void;
  /**
   * True while an existing user message is being edited: sending
   * replaces it (previous text kept in its revisions) instead of
   * starting a new turn.
   */
  editing?: boolean;
  onCancelEdit?: () => void;
  /** Lets the screen focus the field after a swipe-to-reply. */
  inputRef?: React.RefObject<any>;
}) {
  const theme = useTheme();
  const canSend = !!value.trim() && !busy && !disabled;

  return (
    <View
      style={[
        styles.wrap,
        // The composer's own field carries the border. The bar behind it
        // only draws the line that separates it from the thread — and
        // only when it is glass; in the solid material the composer sits
        // straight on the canvas, the way Evorez Ai draws it.
        theme.glass
          ? glassBar(theme, 'top')
          : { backgroundColor: theme.canvas },
      ]}
    >
      {quote ? (
        <Pressable
          onPress={onPressQuote}
          accessibilityRole="button"
          accessibilityLabel={`Quoting ${quote.authorLabel}. Go to original message`}
          style={[
            styles.quoteChip,
            {
              backgroundColor: theme.surfaceSunken,
              borderLeftColor: theme.accent,
            },
          ]}
        >
          <View style={styles.quoteTexts}>
            <Text
              style={[styles.quoteAuthor, { color: theme.accent }]}
              numberOfLines={1}
            >
              {quote.authorLabel}
            </Text>
            <Text
              style={[styles.quoteText, { color: theme.inkSoft }]}
              numberOfLines={2}
            >
              {quote.excerpt}
            </Text>
          </View>
          {onRemoveQuote ? (
            <Pressable
              onPress={onRemoveQuote}
              hitSlop={TOUCH_SLOP}
              accessibilityRole="button"
              accessibilityLabel="Remove quote"
              style={styles.quoteRemove}
            >
              <Icon name="close" size={15} color={theme.inkSoft} />
            </Pressable>
          ) : null}
        </Pressable>
      ) : null}

      {imageName ? (
        <View
          style={[
            styles.quoteChip,
            {
              backgroundColor: theme.surfaceSunken,
              borderLeftColor: theme.accent,
            },
          ]}
        >
          <Icon name="image" size={15} color={theme.accent} />
          <View style={styles.quoteTexts}>
            <Text
              style={[styles.quoteAuthor, { color: theme.accent }]}
              numberOfLines={1}
            >
              {imageName}
            </Text>
            <Text style={[styles.quoteText, { color: theme.inkSoft }]}>
              Attached — sent only with your next message, only if the
              model can read images.
            </Text>
          </View>
          {onRemoveImage ? (
            <Pressable
              onPress={onRemoveImage}
              hitSlop={TOUCH_SLOP}
              accessibilityRole="button"
              accessibilityLabel="Remove image attachment"
              style={styles.quoteRemove}
            >
              <Icon name="close" size={15} color={theme.inkSoft} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {editing ? (
        <View
          style={[
            styles.editingChip,
            {
              backgroundColor: theme.surfaceSunken,
              borderLeftColor: theme.accent,
            },
          ]}
        >
          <Icon name="pencil" size={14} color={theme.accent} />
          <Text style={[styles.editingText, { color: theme.inkSoft }]}>
            Editing your message — sending replaces it; the previous
            text is kept.
          </Text>
          {onCancelEdit ? (
            <Pressable
              onPress={onCancelEdit}
              hitSlop={TOUCH_SLOP}
              accessibilityRole="button"
              accessibilityLabel="Cancel editing"
              style={styles.quoteRemove}
            >
              <Icon name="close" size={15} color={theme.inkSoft} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {onPressMode || onPressPlan || onPause || onPressTools || overrideLabel || onPressAt ? (
        <View style={styles.tray} accessibilityLabel="Composer tools tray">
          {onPressMode && modeLabel ? (
            <Pressable
              onPress={onPressMode}
              accessibilityRole="button"
              accessibilityLabel={`Mode: ${modeLabel}. Change mode`}
              style={[styles.trayChip, { backgroundColor: theme.accentWash, borderColor: theme.accentBorder }]}
            >
              <Text style={[styles.modelText, { color: theme.accent }]}>{modeLabel}</Text>
            </Pressable>
          ) : null}
          {onPressPlan ? (
            <Pressable
              onPress={onPressPlan}
              accessibilityRole="button"
              accessibilityLabel="Open agent plan and recovery"
              style={[styles.trayChip, { backgroundColor: theme.surfaceSunken, borderColor: theme.border }]}
            >
              <Text style={[styles.modelText, { color: theme.inkSoft }]}>
                {planLabel ?? 'Plan'}
              </Text>
            </Pressable>
          ) : null}
          {onPause && busy ? (
            <Pressable
              onPress={onPause}
              accessibilityRole="button"
              accessibilityLabel="Pause agent turn"
              style={[styles.trayChip, { backgroundColor: theme.surfaceSunken, borderColor: theme.border }]}
            >
              <Text style={[styles.modelText, { color: theme.inkSoft }]}>Pause</Text>
            </Pressable>
          ) : null}
          {onPressTools ? (
            <Pressable
              onPress={onPressTools}
              accessibilityRole="button"
              accessibilityLabel={`Tools: ${toolsLabel ?? 'off'}. Toggle tools`}
              accessibilityState={{ selected: toolsLabel === 'on' }}
              style={[styles.trayChip, { backgroundColor: theme.surfaceSunken, borderColor: theme.border }]}
            >
              <Text style={[styles.modelText, { color: theme.inkSoft }]}>Tools {toolsLabel ?? 'off'}</Text>
            </Pressable>
          ) : null}
          {onPressAt ? (
            <Pressable
              onPress={onPressAt}
              accessibilityRole="button"
              accessibilityLabel="Mention a model"
              style={[styles.trayChip, { backgroundColor: theme.surfaceSunken, borderColor: theme.border }]}
            >
              <Text style={[styles.modelText, { color: theme.inkSoft }]}>@ Model</Text>
            </Pressable>
          ) : null}
          {overrideLabel ? (
            <Pressable
              onPress={onClearOverride}
              accessibilityRole="button"
              accessibilityLabel={`Clear one-reply model override ${overrideLabel}`}
              style={[styles.trayChip, { backgroundColor: theme.accentWash, borderColor: theme.accentBorder }]}
            >
              <Text style={[styles.modelText, { color: theme.accent }]}>This reply: {overrideLabel} ×</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.field,
          {
            backgroundColor: theme.surfaceSunken,
            borderColor: theme.accentBorder,
          },
        ]}
      >
        <TextInput
          ref={inputRef}
          style={[styles.input, { color: theme.ink }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.inkFaint}
          multiline
          editable={!disabled}
          onSubmitEditing={canSend ? onSend : undefined}
          blurOnSubmit={false}
          accessibilityLabel="Message"
          textAlignVertical="top"
        />

        <View style={styles.row}>
          {onPressAttachImage ? (
            <Pressable
              onPress={onPressAttachImage}
              style={[styles.circle, { backgroundColor: theme.surfaceSunken }]}
              accessibilityRole="button"
              accessibilityLabel="Attach image"
              hitSlop={TOUCH_SLOP}
            >
              <Icon name="plus" size={20} color={theme.inkSoft} />
            </Pressable>
          ) : null}

          {onPressNewChat ? (
            <Pressable
              onPress={onPressNewChat}
              style={[styles.circle, { backgroundColor: theme.surfaceSunken }]}
              accessibilityRole="button"
              accessibilityLabel="New chat"
              hitSlop={TOUCH_SLOP}
            >
              <Icon
                name={onPressAttachImage ? 'chat' : 'plus'}
                size={20}
                color={theme.inkSoft}
              />
            </Pressable>
          ) : null}

          {!onPressAttachImage && !onPressNewChat ? (
            <View style={styles.circle} />
          ) : null}

          <View style={styles.spacer} />

          {onPressMic ? (
            <Pressable
              onPress={onPressMic}
              style={[
                styles.circle,
                {
                  backgroundColor: micActive
                    ? theme.danger
                    : theme.accentWash,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                micActive ? 'Stop dictation' : 'Dictate message'
              }
              accessibilityState={{ selected: !!micActive }}
              hitSlop={TOUCH_SLOP}
            >
              <Icon
                name="mic"
                size={17}
                color={micActive ? '#FFFFFF' : theme.inkSoft}
              />
            </Pressable>
          ) : null}

          {onPressModel ? (
            <Pressable
              onPress={onPressModel}
              style={[styles.modelPill, { backgroundColor: theme.accentWash, borderColor: theme.accentBorder }]}
              accessibilityRole="button"
              accessibilityLabel={`Model: ${modelLabel ?? 'choose'}. Change model`}
              hitSlop={TOUCH_SLOP}
            >
              <Text style={[styles.modelText, { color: theme.accent }]} numberOfLines={1}>
                {modelLabel ?? 'Choose a model'}
              </Text>
              <Icon name="chevronDown" size={14} color={theme.accent} />
            </Pressable>
          ) : null}

          {busy && canStop ? (
            <Pressable
              onPress={onStop}
              style={[
                styles.circle,
                styles.sendCircle,
                { backgroundColor: theme.ink },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Stop generating"
              hitSlop={TOUCH_SLOP}
            >
              <Icon name="stop" size={15} color={theme.canvas} />
            </Pressable>
          ) : (
            <Pressable
              onPress={canSend ? onSend : undefined}
              disabled={!canSend}
              style={[
                styles.circle,
                styles.sendCircle,
                {
                  // Evorez Ai draws the send control as a filled circle
                  // in ink; when there is nothing to send it greys out
                  // rather than disappearing.
                  backgroundColor: canSend ? theme.accentFill : theme.inkFaint,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              hitSlop={TOUCH_SLOP}
            >
              <Icon
                name="send"
                size={18}
                color={canSend ? theme.onAccent : theme.canvas}
              />
            </Pressable>
          )}
        </View>
      </View>

      {cloudProvider ? (
        <Text style={[styles.disclaimer, { color: theme.inkFaint }]}>
          {`This model runs on ${cloudProvider}, so your message leaves this phone.`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },

  tray: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingBottom: spacing.xs,
  },
  trayChip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },

  field: {
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },

  // 17-point type on a 44-point line — the size iOS uses for a text
  // field, and the reason the field reads as a text field rather than
  // as a caption. It grows to six lines and then scrolls.
  input: {
    fontSize: 17,
    lineHeight: 22,
    minHeight: 44,
    maxHeight: 132,
    paddingTop: 0,
    paddingBottom: 0,
    margin: 0,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    minHeight: CIRCLE,
  },
  spacer: { flex: 1 },

  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircle: {
    marginLeft: spacing.xs,
  },

  modelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '58%',
    height: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modelText: { fontSize: 13.5, fontWeight: '500' },

  editingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 3,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  editingText: { flex: 1, fontSize: 13, lineHeight: 18 },
  quoteChip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderLeftWidth: 3,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  quoteTexts: { flex: 1 },
  quoteAuthor: { fontSize: 12.5, fontWeight: '700' },
  quoteText: { fontSize: 13.5, lineHeight: 18 },
  quoteRemove: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },

  disclaimer: {
    fontSize: 11.5,
    lineHeight: 15,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
