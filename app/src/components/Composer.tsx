import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { glassBar, radius, spacing, typography } from '../theme';
import { Icon } from './Icon';

/**
 * The buttons in the composer are drawn small — a 36dp circle inside a
 * field is the proportion — but the *target* has to be 48dp on Android.
 * hitSlop grows the target without changing how it looks.
 */
const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * The composer.
 *
 * Atomic Chat draws its composer as one large rounded field with the
 * controls *inside* it: the text on top, and a row underneath with a
 * circular button on the left, the model picker and a circular send
 * button on the right. The field is a soft grey — the foreground at 4%
 * over the canvas — with no border of its own.
 *
 * The model picker sits in that row rather than above the field,
 * because a model is a choice about this message, not about the
 * screen.
 */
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
  onPressNewChat,
  canStop,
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
  onPressNewChat?: () => void;
  canStop?: boolean;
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
        // straight on the canvas, the way Atomic Chat draws it.
        theme.glass
          ? glassBar(theme, 'top')
          : { backgroundColor: theme.canvas },
      ]}
    >
      <View
        style={[
          styles.field,
          {
            backgroundColor: theme.surfaceSunken,
            borderColor: theme.border,
          },
        ]}
      >
        <TextInput
          style={[styles.input, { color: theme.ink }, typography.body]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.inkFaint}
          multiline
          editable={!disabled}
          onSubmitEditing={canSend ? onSend : undefined}
          blurOnSubmit={false}
        />

        <View style={styles.row}>
          {onPressNewChat ? (
            <Pressable
              onPress={onPressNewChat}
              style={[styles.circle, { backgroundColor: theme.accentWash }]}
              accessibilityRole="button"
              accessibilityLabel="New chat"
              hitSlop={TOUCH_SLOP}
            >
              <Icon name="pencil" size={16} color={theme.inkSoft} />
            </Pressable>
          ) : (
            <View style={styles.circle} />
          )}

          <View style={styles.spacer} />

          {onPressModel ? (
            <Pressable
              onPress={onPressModel}
              style={[styles.modelPill, { backgroundColor: theme.accentWash }]}
              accessibilityRole="button"
              accessibilityLabel={`Model: ${modelLabel ?? 'choose'}. Change model`}
              hitSlop={TOUCH_SLOP}
            >
              <Text
                style={[styles.modelText, { color: theme.ink }]}
                numberOfLines={1}
              >
                {modelLabel ?? 'Choose a model'}
              </Text>
              <Icon name="chevronDown" size={12} color={theme.inkFaint} />
            </Pressable>
          ) : null}

          {busy && canStop ? (
            <Pressable
              onPress={onStop}
              style={[styles.circle, styles.sendCircle, { backgroundColor: theme.ink }]}
              accessibilityRole="button"
              accessibilityLabel="Stop generating"
              hitSlop={TOUCH_SLOP}
            >
              <Icon name="stop" size={13} color={theme.canvas} />
            </Pressable>
          ) : (
            <Pressable
              onPress={canSend ? onSend : undefined}
              disabled={!canSend}
              style={[
                styles.circle,
                styles.sendCircle,
                {
                  // Atomic Chat draws the send control as a filled circle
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
                size={16}
                color={canSend ? theme.onAccent : theme.canvas}
              />
            </Pressable>
          )}
        </View>
      </View>

      <Text style={[styles.disclaimer, { color: theme.inkFaint }]}>
        Evorez Ai runs on this device. It can be wrong — check what matters.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },

  field: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  input: {
    flex: 1,
    maxHeight: 140,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    minHeight: 22,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  spacer: { flex: 1 },

  circle: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  modelText: { ...typography.footnote, fontWeight: '500' },

  disclaimer: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
