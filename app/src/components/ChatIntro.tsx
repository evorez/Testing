import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { formatBytes, radius, spacing, typography } from '../theme';
import type { ModelEntry } from '../types';
import type { WelcomeChoice } from '../store/settings';
import { BrandTile } from './BrandMark';

/** The quiet, centred empty state above the composer. */
export function ChatIntro({
  style,
  onChooseModel,
  onBrowseModels,
  onChooseWelcome,
  onSkipWelcome,
  welcomeChoice,
  welcomeCompleted = true,
  starter,
}: {
  style?: object;
  onChooseModel?: () => void;
  onBrowseModels?: () => void;
  onChooseWelcome?: (choice: WelcomeChoice) => void;
  onSkipWelcome?: () => void;
  welcomeChoice?: WelcomeChoice | null;
  welcomeCompleted?: boolean;
  starter?: {
    model: ModelEntry;
    fitLabel: string;
    costLabel: string;
    consentLabel: string;
  } | null;
}) {
  const theme = useTheme();
  const showWelcome = !welcomeCompleted && !!onChooseWelcome;

  return (
    <View style={[styles.wrap, style]}>
      <BrandTile
        size={72}
        background={theme.surfaceSunken}
        color={theme.ink}
        style={styles.mark}
      />
      <Text style={[styles.eyebrow, { color: theme.inkFaint }]}>
        YOUR AI. YOUR MODELS. YOUR RULES.
      </Text>
      <Text style={[styles.title, { color: theme.ink }, typography.display]}>
        What can I help with?
      </Text>
      <Text style={[styles.subtitle, { color: theme.inkSoft }]}>
        {showWelcome
          ? 'Choose a starting preference. You can change it later, and nothing is downloaded without your consent.'
          : 'Ask a question, or choose a model to begin.'}
      </Text>

      {showWelcome ? (
        <View style={styles.welcomeChoices} accessibilityLabel="Welcome choices">
          {([
            ['local', 'Local first', 'Keep inference on this phone.'],
            ['api', 'API ready', 'Allow provider models when you choose them.'],
            ['both', 'Local + API', 'Keep both options available.'],
          ] as const).map(([choice, label, detail]) => (
            <Pressable
              key={choice}
              onPress={() => onChooseWelcome?.(choice)}
              accessibilityRole="button"
              accessibilityLabel={`Welcome: ${label}`}
              accessibilityState={{ selected: welcomeChoice === choice }}
              style={[
                styles.choice,
                {
                  backgroundColor: welcomeChoice === choice ? theme.accentWash : theme.surface,
                  borderColor: welcomeChoice === choice ? theme.accentBorder : theme.border,
                },
              ]}
            >
              <Text style={[styles.choiceTitle, { color: theme.ink }]}>{label}</Text>
              <Text style={[styles.choiceDetail, { color: theme.inkSoft }]}>{detail}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {starter && !showWelcome ? (
        <View style={[styles.starter, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.starterEyebrow, { color: theme.accent }]}>SMALL STARTER OFFER</Text>
          <Text style={[styles.starterTitle, { color: theme.ink }]}>{starter.model.name}</Text>
          <Text style={[styles.starterMeta, { color: theme.inkSoft }]}>
            {formatBytes(starter.model.sizeBytes)} · {starter.model.license} · {starter.fitLabel}
          </Text>
          <Text style={[styles.starterMeta, { color: theme.inkSoft }]}>{starter.costLabel}</Text>
          <Text style={[styles.starterConsent, { color: theme.inkFaint }]}>{starter.consentLabel}</Text>
          <Pressable
            onPress={onBrowseModels}
            accessibilityRole="button"
            accessibilityLabel="Review starter model"
            style={[styles.primaryButton, { backgroundColor: theme.accentWash, borderColor: theme.accentBorder }]}
          >
            <Text style={[styles.buttonText, { color: theme.accent }]}>Review starter model</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          onPress={onChooseModel}
          disabled={!onChooseModel}
          accessibilityRole="button"
          accessibilityLabel="Choose a model"
          accessibilityState={{ disabled: !onChooseModel }}
          style={[styles.primaryButton, { backgroundColor: theme.accentWash, borderColor: theme.accentBorder }]}
        >
          <Text style={[styles.buttonText, { color: theme.accent }]}>Choose a model</Text>
        </Pressable>
        {onBrowseModels ? (
          <Pressable
            onPress={onBrowseModels}
            accessibilityRole="button"
            accessibilityLabel="Browse Model Hub"
            style={[styles.secondaryButton, { borderColor: theme.border }]}
          >
            <Text style={[styles.buttonText, { color: theme.inkSoft }]}>Browse Model Hub</Text>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        onPress={onSkipWelcome}
        disabled={!onSkipWelcome}
        accessibilityRole="button"
        accessibilityLabel="Skip welcome"
        accessibilityState={{ disabled: !onSkipWelcome }}
        style={styles.skip}
      >
        <Text style={[styles.skipText, { color: theme.inkFaint }]}>
          {showWelcome ? 'Skip welcome' : 'Your chats stay on this device'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.xl, paddingVertical: spacing.lg, alignItems: 'center', width: '100%' },
  mark: { marginBottom: spacing.md },
  eyebrow: { ...typography.caption2, letterSpacing: 0.8, textAlign: 'center', marginBottom: spacing.xs },
  title: { textAlign: 'center', maxWidth: 390 },
  subtitle: { ...typography.bodySm, textAlign: 'center', maxWidth: 390, marginTop: spacing.sm, lineHeight: 21 },
  welcomeChoices: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.lg, width: '100%' },
  choice: { flexBasis: 150, flexGrow: 1, maxWidth: 220, minHeight: 76, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: spacing.sm },
  choiceTitle: { ...typography.body, fontWeight: '600' },
  choiceDetail: { ...typography.caption, marginTop: 3, lineHeight: 17 },
  starter: { width: '100%', maxWidth: 390, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: spacing.md, marginTop: spacing.lg },
  starterEyebrow: { ...typography.caption2, fontWeight: '700', letterSpacing: 0.7 },
  starterTitle: { ...typography.headline, marginTop: spacing.xs },
  starterMeta: { ...typography.caption, marginTop: 3 },
  starterConsent: { ...typography.caption, marginTop: spacing.sm, lineHeight: 17 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.lg },
  primaryButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  secondaryButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  buttonText: { ...typography.body, fontWeight: '600' },
  skip: { minHeight: 44, justifyContent: 'center', marginTop: spacing.xs },
  skipText: { ...typography.caption },
});
