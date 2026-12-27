import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { Icon } from './Icon';

/**
 * The buttons in the composer are drawn small — a 32dp circle inside a
 * field is the proportion — but the *target* has to be 48dp on Android.
 * hitSlop grows the target without changing how it looks.
 */
const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * The composer.
 *
 * A single rounded field with the send button inside it on the right, the
 * way ChatGPT does it: nothing above the field except the model name, and
 * a small disclaimer below it. The model name is a button — switching
 * models takes one tap.
 *
 * On iOS the send control is a filled circle in the accent colour, and
 * the field it sits in is a sunken surface with no border of its own.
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
    <View style={[styles.wrap, { backgroundColor: theme.canvas }]}>
      <View style={styles.metaRow}>
        {onPressNewChat ? (
          <Pressable
            onPress={onPressNewChat}
            style={styles.metaButton}
            accessibilityRole="button"
            accessibilityLabel="New chat"
            hitSlop={TOUCH_SLOP}
          >
            <Icon name="pencil" size={16} color={theme.accent} />
            <Text style={[styles.metaText, { color: theme.accent }]}>
              New chat
            </Text>
          </Pressable>
        ) : null}
        <View style={styles.spacer} />
        {onPressModel ? (
          <Pressable
            onPress={onPressModel}
            style={styles.metaButton}
            accessibilityRole="button"
            accessibilityLabel={`Model: ${modelLabel ?? 'choose'}. Change model`}
            hitSlop={TOUCH_SLOP}
          >
            <Text
              style={[styles.metaText, { color: theme.accent }]}
              numberOfLines={1}
            >
              {modelLabel ?? 'Choose a model'}
            </Text>
            <Icon name="chevronDown" size={13} color={theme.accent} />
          </Pressable>
        ) : null}
      </View>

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

        {busy && canStop ? (
          <Pressable
            onPress={onStop}
            style={[styles.sendButton, { backgroundColor: theme.ink }]}
            accessibilityRole="button"
            accessibilityLabel="Stop generating"
            hitSlop={TOUCH_SLOP}
          >
            <Icon name="stop" size={14} color={theme.canvas} />
          </Pressable>
        ) : (
          <Pressable
            onPress={canSend ? onSend : undefined}
            disabled={!canSend}
            style={[
              styles.sendButton,
              {
                backgroundColor: canSend ? theme.accentFill : theme.surface,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            hitSlop={TOUCH_SLOP}
          >
            <Icon
              name="send"
              size={16}
              color={canSend ? theme.onAccent : theme.inkFaint}
            />
          </Pressable>
        )}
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
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  spacer: { flex: 1 },
  metaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: 6,
    paddingHorizontal: spacing.xs,
    // 44dp so the row is easy to hit even on a small phone.
    minHeight: 44,
  },
  metaText: { ...typography.callout, fontWeight: '500' },

  field: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: radius.xxl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm,
    minHeight: 44,
  },
  input: {
    flex: 1,
    maxHeight: 140,
    paddingTop: 2,
    paddingBottom: 2,
  },
  sendButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
    marginBottom: 2,
  },

  disclaimer: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
