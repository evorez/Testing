import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme';
import { BrandTile } from './BrandMark';

/**
 * A branded, deliberately quiet empty chat state. Navigation and model
 * selection stay in their existing destinations; this screen does not add
 * Plan, Tools, Model, Voice, or New Chat controls back to the homepage.
 */
export function ChatIntro({ style }: { style?: object }) {
  const theme = useTheme();

  return (
    <View style={[styles.wrap, style]}>
      <BrandTile size={72} color={theme.ink} style={styles.mark} />
      <Text style={[styles.title, { color: theme.ink }, typography.display]}>
        What can I help with?
      </Text>
      <Text style={[styles.tagline, { color: theme.inkSoft }]}>
        YOUR AI. YOUR MODELS. YOUR RULES.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
    width: '100%',
  },
  mark: { marginBottom: spacing.lg },
  title: {
    textAlign: 'center',
    maxWidth: 360,
  },
  tagline: {
    ...typography.caption1,
    letterSpacing: 0.8,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
