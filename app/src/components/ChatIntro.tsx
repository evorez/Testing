import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme';
import { BrandMark } from './BrandMark';

/**
 * The home screen of the chat.
 *
 * Atomic Chat opens on a mark, a question, and an empty composer:
 * "How can I help you today?" set large in the middle of a grey canvas.
 * The mark sits above the question rather than beside it, so the screen
 * has one clear axis and nothing competes with the composer.
 *
 * The question is the app's most prominent piece of text, so it is set
 * at the same weight and tracking Atomic Chat uses — weight 500 with a
 * little negative tracking — rather than in the platform's large-title
 * bold.
 */
export function ChatIntro({
  onChooseModel,
  style,
}: {
  /** Offered only when there is no model to talk to yet. */
  onChooseModel?: () => void;
  /** Lets the screen place the block — the app centres it in the space
   *  above the composer, the way Atomic Chat centres its writing line. */
  style?: object;
}) {
  const theme = useTheme();

  return (
    <View style={[styles.wrap, style]}>
      <BrandMark size={60} color={theme.accent} style={styles.mark} />

      <Text style={[styles.title, { color: theme.ink }, typography.display]}>
        How can I help you today?
      </Text>

      <Text style={[styles.body, { color: theme.inkSoft }, typography.body]}>
        Every token is generated on this device. No account, no API key, no
        usage meter.
      </Text>

      {onChooseModel ? (
        <Pressable
          onPress={onChooseModel}
          style={[styles.button, { backgroundColor: theme.accentFill }]}
          accessibilityRole="button"
          accessibilityLabel="Choose a model"
        >
          <Text style={[styles.buttonText, { color: theme.onAccent }]}>
            Choose a model
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
  },
  mark: { marginBottom: spacing.xl },
  title: {
    textAlign: 'center',
    marginBottom: spacing.sm,
    maxWidth: 320,
  },
  body: {
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 21,
  },
  button: {
    marginTop: spacing.xl,
    borderRadius: 999,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm + 2,
    minHeight: 40,
    justifyContent: 'center',
  },
  buttonText: { fontSize: 14, fontWeight: '500' },
});
