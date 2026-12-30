import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { glassBar, radius, spacing } from '../theme';
import { Icon } from './Icon';
import { hasUnfinishedMention } from './mentions';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { QuoteRef } from '../types';

const TOUCH_SLOP = { top: 6, bottom: 6, left: 6, right: 6 };
const CIRCLE = 38;

/**
 * A single floating input capsule. Model, voice and new-chat destinations
 * live in the drawer; this component keeps only writing and attachment
 * actions close to the draft.
 */
export function Composer({
  value,
  onChangeText,
  onSend,
  onStop,
  busy,
  disabled,
  placeholder,
  imageName,
  onPressAttachImage,
  onRemoveImage,
  canStop = true,
  cloudProvider,
  quote,
  onRemoveQuote,
  onPressQuote,
  editing,
  onCancelEdit,
  inputRef,
  onSelectionChange,
  onOpenModelPicker,
}: {
  value: string;
  onChangeText: (t: string) => void;
  onSend: () => void;
  onStop?: () => void;
  busy: boolean;
  disabled?: boolean;
  placeholder: string;
  /** Attached image's file name, shown as a preview above the capsule. */
  imageName?: string | null;
  onPressAttachImage?: () => void;
  onRemoveImage?: () => void;
  canStop?: boolean;
  /** The provider a cloud model runs on; never hide the disclosure. */
  cloudProvider?: string;
  quote?: QuoteRef | null;
  onRemoveQuote?: () => void;
  onPressQuote?: () => void;
  editing?: boolean;
  onCancelEdit?: () => void;
  inputRef?: React.RefObject<any>;
  onSelectionChange?: React.ComponentProps<typeof TextInput>['onSelectionChange'];
  /** Non-visible, screen-reader alternative to typing @model. */
  onOpenModelPicker?: () => void;
}) {
  const theme = useTheme();
  const textScale = theme.textScale ?? 1;
  const reduceMotion = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const focusProgress = useRef(new Animated.Value(0)).current;
  const actionBusy = busy && canStop && !!onStop;
  const actionProgress = useRef(new Animated.Value(actionBusy ? 1 : 0)).current;
  const unfinishedMention = hasUnfinishedMention(value);
  const canSend =
    !!value.trim() && !busy && !disabled && !unfinishedMention;

  useEffect(() => {
    const animation = Animated.timing(focusProgress, {
      toValue: focused ? 1 : 0,
      duration: reduceMotion ? 0 : 160,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [focused, focusProgress, reduceMotion]);

  useEffect(() => {
    const animation = Animated.timing(actionProgress, {
      toValue: actionBusy ? 1 : 0,
      duration: reduceMotion ? 0 : 180,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [actionBusy, actionProgress, reduceMotion]);

  return (
    <View
      style={[
        styles.wrap,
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
              Attached — sent only with your next message, only if the model can
              read images.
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
            Editing your message — sending replaces it; the previous text is
            kept.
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

      <View
        style={[
          styles.field,
          {
            backgroundColor: theme.surfaceSunken,
            borderColor: theme.accentBorder,
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.focusRing,
            {
              borderColor: theme.accent,
              opacity: focusProgress,
            },
          ]}
        />
        <View style={styles.capsuleRow}>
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

          <TextInput
            ref={inputRef}
            style={[
              styles.input,
              {
                color: theme.ink,
                fontSize: 17 * textScale,
                lineHeight: 24 * textScale,
              },
            ]}
            value={value}
            onChangeText={onChangeText}
            onSelectionChange={onSelectionChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={placeholder}
            placeholderTextColor={theme.inkFaint}
            multiline
            editable={!disabled}
            onSubmitEditing={canSend ? onSend : undefined}
            blurOnSubmit={false}
            accessibilityLabel="Message"
            accessibilityActions={
              onOpenModelPicker
                ? [{ name: 'select-model', label: 'Choose model' }]
                : undefined
            }
            onAccessibilityAction={event => {
              if (event.nativeEvent.actionName === 'select-model') {
                onOpenModelPicker?.();
              }
            }}
            textAlignVertical="top"
          />

          <Pressable
            onPress={actionBusy ? onStop : canSend ? onSend : undefined}
            disabled={!actionBusy && !canSend}
            style={[
              styles.circle,
              styles.sendCircle,
              {
                backgroundColor: actionBusy
                  ? theme.ink
                  : canSend
                    ? theme.accentFill
                    : theme.inkFaint,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={actionBusy ? 'Stop generating' : 'Send message'}
            accessibilityState={{ disabled: !actionBusy && !canSend }}
            hitSlop={TOUCH_SLOP}
          >
            <Animated.View
              style={[
                styles.actionIcon,
                {
                  opacity: actionProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 0],
                  }),
                  transform: [
                    {
                      scale: actionProgress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1, 0.75],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Icon
                name="send"
                size={18}
                color={canSend || actionBusy ? theme.onAccent : theme.canvas}
              />
            </Animated.View>
            <Animated.View
              style={[
                styles.actionIcon,
                styles.actionIconOverlay,
                {
                  opacity: actionProgress,
                  transform: [
                    {
                      scale: actionProgress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.75, 1],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Icon name="stop" size={15} color={theme.canvas} />
            </Animated.View>
          </Pressable>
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
  field: {
    position: 'relative',
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
  },
  focusRing: {
    ...StyleSheet.absoluteFill,
    borderRadius: 28,
    borderWidth: 1.5,
  },
  capsuleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 52,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 17,
    lineHeight: 22,
    minHeight: 44,
    maxHeight: 132,
    paddingTop: 0,
    paddingBottom: 0,
    margin: 0,
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sendCircle: { marginLeft: spacing.xs },
  actionIcon: { alignItems: 'center', justifyContent: 'center' },
  actionIconOverlay: { ...StyleSheet.absoluteFill },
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
