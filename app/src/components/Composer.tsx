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

/**
 * The composer.
 *
 * A rounded field with the send button tucked inside, the way Claude does
 * it. The model name and a stop button live on the same row, so switching
 * models never takes more than one tap.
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
          <Pressable onPress={onPressNewChat} style={styles.metaButton}>
            <Text style={[styles.metaText, { color: theme.inkSoft }]}>
              + New chat
            </Text>
          </Pressable>
        ) : null}
        <View style={styles.spacer} />
        {onPressModel ? (
          <Pressable onPress={onPressModel} style={styles.metaButton}>
            <Text style={[styles.metaText, { color: theme.inkSoft }]} numberOfLines={1}>
              {modelLabel ?? 'Choose a model'}
            </Text>
            <Text style={[styles.chevron, { color: theme.inkFaint }]}> ▾</Text>
          </Pressable>
        ) : null}
      </View>

      <View
        style={[
          styles.field,
          {
            backgroundColor: theme.surface,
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
            accessibilityLabel="Stop generating"
          >
            <View style={[styles.stopSquare, { backgroundColor: theme.canvas }]} />
          </Pressable>
        ) : (
          <Pressable
            onPress={canSend ? onSend : undefined}
            disabled={!canSend}
            style={[
              styles.sendButton,
              {
                backgroundColor: canSend ? theme.accent : theme.surfaceSunken,
              },
            ]}
            accessibilityLabel="Send message"
          >
            <Text
              style={[
                styles.arrow,
                { color: canSend ? theme.onAccent : theme.inkFaint },
              ]}
            >
              ↑
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xs },
  spacer: { flex: 1 },
  metaButton: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2 },
  metaText: { fontSize: 12.5, fontWeight: '600' },
  chevron: { fontSize: 11 },

  field: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: radius.xxl,
    borderWidth: 1,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm,
    minHeight: 52,
  },
  input: {
    flex: 1,
    maxHeight: 140,
    paddingTop: 4,
    paddingBottom: 4,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
    marginBottom: 2,
  },
  arrow: { fontSize: 19, fontWeight: '800', lineHeight: 22 },
  stopSquare: { width: 11, height: 11, borderRadius: 2 },
});
