import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import {
  canRestoreCheckpoint,
  canRetryCheckpointStep,
  planProgress,
  type AgentAction,
  type AgentCheckpoint,
  type AgentPlanStep,
} from '../agent/plan';
import { Icon } from './Icon';

/** A readable, owner-controlled view of the actual agent loop. */
export function AgentRecoveryPanel({
  plan,
  actions,
  checkpoint,
  checkpoints,
  busy,
  onPause,
  onStop,
  onResume,
  onRetryStep,
  onEditStep,
  onSelectCheckpoint,
  open: controlledOpen,
  onToggle,
  requireAgentOwnership,
}: {
  plan: AgentPlanStep[];
  actions: AgentAction[];
  checkpoint: AgentCheckpoint | null;
  checkpoints: AgentCheckpoint[];
  busy: boolean;
  onPause?: () => void;
  onStop?: () => void;
  onResume?: (checkpoint: AgentCheckpoint) => void;
  onRetryStep?: (checkpoint: AgentCheckpoint, stepId: string) => void;
  onEditStep?: (plan: AgentPlanStep[], id: string, title: string) => void;
  onSelectCheckpoint?: (checkpoint: AgentCheckpoint) => void;
  open?: boolean;
  onToggle?: () => void;
  /** Chat-owned recovery refuses legacy records with unknown ownership. */
  requireAgentOwnership?: boolean;
}) {
  const theme = useTheme();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const toggleOpen = () => {
    if (onToggle) onToggle();
    else setInternalOpen(value => !value);
  };
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const progress = planProgress(plan);
  const hasVerifiedOwnership = (candidate: AgentCheckpoint) =>
    !requireAgentOwnership ||
    (candidate.agentId !== undefined && candidate.conversationId !== undefined);
  const resumableFor = (candidate: AgentCheckpoint) =>
    canRestoreCheckpoint(candidate) && hasVerifiedOwnership(candidate);
  const retryableFor = (candidate: AgentCheckpoint, stepId: string) =>
    canRetryCheckpointStep(candidate, stepId) && hasVerifiedOwnership(candidate);
  const resumable = checkpoint ? resumableFor(checkpoint) : false;

  return (
    <View
      style={[
        styles.wrap,
        { borderColor: theme.border, backgroundColor: theme.surface },
      ]}
    >
      <Pressable
        onPress={toggleOpen}
        accessibilityRole="button"
        accessibilityLabel="Toggle agent plan and recovery"
        accessibilityState={{ expanded: open }}
        style={styles.header}
      >
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: theme.ink }]}>
            Agent plan {plan.length ? `· ${progress.completed}/${progress.total}` : ''}
          </Text>
          <Text style={[styles.subtitle, { color: theme.inkFaint }]}>
            {requireAgentOwnership && checkpoint && !hasVerifiedOwnership(checkpoint)
              ? 'Legacy checkpoint — owner review required'
              : checkpoint?.hasExternalSideEffects
                ? 'External action recorded — automatic resume disabled'
                : checkpoint?.status === 'paused'
                  ? 'Paused — review before resuming'
                  : 'Plan, progress and action log'}
          </Text>
        </View>
        <Icon
          name={open ? 'chevronDown' : 'chevronRight'}
          size={16}
          color={theme.inkSoft}
        />
      </Pressable>

      {open ? (
        <View style={styles.body}>
          {plan.length ? (
            <ScrollView style={styles.planList} nestedScrollEnabled>
              {plan.map(step => {
                const editing = editingId === step.id;
                return (
                  <View
                    key={step.id}
                    style={[
                      styles.step,
                      { borderColor: theme.border, backgroundColor: theme.surfaceSunken },
                    ]}
                  >
                    {editing ? (
                      <View style={styles.editRow}>
                        <TextInput
                          value={editingTitle}
                          onChangeText={setEditingTitle}
                          accessibilityLabel={`Edit plan step ${step.title}`}
                          style={[styles.input, { color: theme.ink, borderColor: theme.border }]}
                          autoFocus
                        />
                        <Pressable
                          onPress={() => {
                            if (editingTitle.trim() && onEditStep) {
                              onEditStep(plan, step.id, editingTitle.trim());
                              setEditingId(null);
                            }
                          }}
                          accessibilityRole="button"
                          accessibilityLabel="Save plan step"
                          style={styles.smallButton}
                        >
                          <Text style={[styles.smallButtonText, { color: theme.accent }]}>
                            Save
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setEditingId(null)}
                          accessibilityRole="button"
                          accessibilityLabel="Cancel plan edit"
                          style={styles.smallButton}
                        >
                          <Text style={[styles.smallButtonText, { color: theme.inkSoft }]}>
                            Cancel
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => {
                          setEditingId(step.id);
                          setEditingTitle(step.title);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit plan step ${step.title}`}
                        style={styles.stepText}
                      >
                        <Text style={[styles.stepTitle, { color: theme.ink }]}>
                          {step.title}
                        </Text>
                        <Text style={[styles.stepMeta, { color: theme.inkFaint }]}>
                          {step.status}
                          {step.tool ? ` · ${step.tool}` : ''}
                          {step.sourceUrl ? ' · source recorded' : ''}
                        </Text>
                        {step.error ? (
                          <Text style={[styles.error, { color: theme.danger }]}>
                            {step.error}
                          </Text>
                        ) : null}
                      </Pressable>
                    )}
                    {checkpoint &&
                    retryableFor(checkpoint, step.id) &&
                    onRetryStep ? (
                      <Pressable
                        onPress={() => onRetryStep(checkpoint, step.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Retry ${step.title}`}
                        style={styles.retryButton}
                      >
                        <Text style={[styles.retryText, { color: theme.accent }]}>
                          Retry step
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
          ) : null}

          {actions.length ? (
            <View style={styles.log}>
              <Text style={[styles.logTitle, { color: theme.inkSoft }]}>
                Action log
              </Text>
              {actions.slice(-20).map((action, index) => (
                <Text
                  key={`${action.at}-${index}`}
                  style={[
                    styles.logText,
                    { color: action.isError ? theme.danger : theme.inkSoft },
                  ]}
                >
                  {action.message}
                </Text>
              ))}
            </View>
          ) : null}

          <View style={styles.controls}>
            {busy && onPause ? (
              <Pressable
                onPress={onPause}
                accessibilityRole="button"
                accessibilityLabel="Pause agent turn"
                style={[styles.control, { borderColor: theme.border }]}
              >
                <Text style={[styles.controlText, { color: theme.ink }]}>Pause</Text>
              </Pressable>
            ) : null}
            {busy && onStop ? (
              <Pressable
                onPress={onStop}
                accessibilityRole="button"
                accessibilityLabel="Stop agent turn"
                style={[styles.control, { borderColor: theme.danger }]}
              >
                <Text style={[styles.controlText, { color: theme.danger }]}>Stop</Text>
              </Pressable>
            ) : null}
            {checkpoint && onResume ? (
              <Pressable
                onPress={() => onResume(checkpoint)}
                disabled={busy || !resumable}
                accessibilityRole="button"
                accessibilityLabel="Resume safe agent checkpoint"
                accessibilityState={{ disabled: busy || !resumable }}
                style={[
                  styles.control,
                  { borderColor: theme.accentBorder },
                  (busy || !resumable) && styles.disabled,
                ]}
              >
                <Text style={[styles.controlText, { color: theme.accent }]}>
                  Resume safe checkpoint
                </Text>
              </Pressable>
            ) : null}
          </View>
          {checkpoint?.hasExternalSideEffects ? (
            <Text style={[styles.note, { color: theme.inkFaint }]}>
              An external action may already have happened. Automatic replay is
              off; start a fresh turn or explicitly approve a new action.
            </Text>
          ) : null}

          {checkpoints.length ? (
            <View style={styles.saved}>
              <Text style={[styles.logTitle, { color: theme.inkSoft }]}>
                Saved checkpoints
              </Text>
              {checkpoints.map(saved => (
                <View
                  key={saved.turnId}
                  style={[styles.savedRow, { borderColor: theme.border }]}
                >
                  <Pressable
                    onPress={() => onSelectCheckpoint?.(saved)}
                    accessibilityRole="button"
                    accessibilityLabel={`Review checkpoint ${saved.turnId}`}
                    style={styles.savedReview}
                  >
                    <Text style={[styles.savedTitle, { color: theme.ink }]}>
                      {saved.status} · {saved.plan.length} steps
                    </Text>
                    <Text style={[styles.stepMeta, { color: theme.inkFaint }]}>
                      {new Date(saved.updatedAt).toLocaleString()}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onResume?.(saved)}
                    disabled={busy || !resumableFor(saved)}
                    accessibilityRole="button"
                    accessibilityLabel={`Resume checkpoint ${saved.turnId}`}
                    accessibilityState={{
                      disabled: busy || !resumableFor(saved),
                    }}
                    style={[
                      styles.smallButton,
                      (busy || !resumableFor(saved)) && styles.disabled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.smallButtonText,
                        {
                          color:
                            busy || !resumableFor(saved)
                              ? theme.inkFaint
                              : theme.accent,
                        },
                      ]}
                    >
                      Resume
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  headerText: { flex: 1, minWidth: 0 },
  title: { ...typography.bodySm, fontWeight: '700' },
  subtitle: { ...typography.caption, marginTop: 2 },
  body: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  planList: { maxHeight: 220, flexGrow: 0 },
  step: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    padding: spacing.sm,
    marginBottom: spacing.xs,
  },
  stepText: { minHeight: 44, justifyContent: 'center' },
  stepTitle: { ...typography.bodySm, fontWeight: '600' },
  stepMeta: { ...typography.caption, marginTop: 2 },
  error: { ...typography.caption, marginTop: 3 },
  editRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  input: {
    flex: 1,
    minWidth: 160,
    minHeight: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
  },
  smallButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  smallButtonText: { ...typography.caption, fontWeight: '700' },
  retryButton: { minHeight: 44, justifyContent: 'center' },
  retryText: { ...typography.caption, fontWeight: '700' },
  log: { marginTop: spacing.sm },
  logTitle: { ...typography.caption, fontWeight: '700', marginBottom: spacing.xs },
  logText: { ...typography.caption, lineHeight: 17 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  control: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
  },
  controlText: { ...typography.caption, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  note: { ...typography.caption, lineHeight: 17, marginTop: spacing.sm },
  saved: { marginTop: spacing.md },
  savedRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  savedReview: { flex: 1, minWidth: 0, paddingVertical: spacing.xs },
  savedTitle: { ...typography.caption, fontWeight: '600' },
});
