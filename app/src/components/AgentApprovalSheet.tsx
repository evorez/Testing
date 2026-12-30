import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import type { ToolCall } from '../types';

/** Explicit, per-call approval. No tool runs while this sheet is open. */
export function AgentApprovalSheet({
  call,
  onApprove,
  onDeny,
  onStop,
}: {
  call: ToolCall;
  onApprove: () => void;
  onDeny: () => void;
  onStop?: () => void;
}) {
  const theme = useTheme();
  const preview = JSON.stringify(call.args, null, 2).slice(0, 4000);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDeny}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onDeny}
          accessibilityLabel="Deny tool action"
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.eyebrow, { color: theme.accent }]}>
            APPROVAL REQUIRED
          </Text>
          <Text style={[styles.title, { color: theme.ink }]}>
            Allow {call.name}?
          </Text>
          <Text style={[styles.body, { color: theme.inkSoft }]}>
            This approval applies only to this tool call. It does not grant
            standing network, file, external-action, or cost permission.
          </Text>
          <ScrollView style={styles.preview} nestedScrollEnabled>
            <Text selectable style={[styles.previewText, { color: theme.ink }]}>
              {preview}
            </Text>
          </ScrollView>
          <Text style={[styles.note, { color: theme.inkFaint }]}>
            Denying records no external side effect. Approving allows this call
            to execute; a later pause or failure will not automatically replay it.
          </Text>
          {onStop ? (
            <Pressable
              onPress={onStop}
              accessibilityRole="button"
              accessibilityLabel="Stop turn and deny tool action"
              style={[styles.stopButton, { borderColor: theme.danger }]}
            >
              <Text style={[styles.buttonText, { color: theme.danger }]}>
                Stop turn
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.buttons}>
            <Pressable
              onPress={onDeny}
              accessibilityRole="button"
              accessibilityLabel="Deny tool action"
              style={[styles.button, { borderColor: theme.border }]}
            >
              <Text style={[styles.buttonText, { color: theme.ink }]}>Deny</Text>
            </Pressable>
            <Pressable
              onPress={onApprove}
              accessibilityRole="button"
              accessibilityLabel="Approve tool action"
              style={[styles.button, { backgroundColor: theme.accentFill }]}
            >
              <Text style={[styles.buttonText, { color: theme.onAccent }]}>
                Approve
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  sheet: {
    maxHeight: '82%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
  },
  eyebrow: { ...typography.caption, fontWeight: '700', letterSpacing: 0.8 },
  title: { ...typography.title2, marginTop: spacing.xs },
  body: { ...typography.bodySm, lineHeight: 20, marginTop: spacing.sm },
  preview: {
    maxHeight: 220,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(127,127,127,0.10)',
  },
  previewText: { ...typography.bodySm, fontFamily: 'monospace' },
  note: { ...typography.caption, lineHeight: 17, marginTop: spacing.md },
  stopButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
    marginTop: spacing.sm,
  },
  buttons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  button: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
  },
  buttonText: { ...typography.body, fontWeight: '700' },
});
