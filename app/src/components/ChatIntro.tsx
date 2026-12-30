import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme';

/**
 * The deliberately quiet empty chat state. The header and composer remain
 * the only controls around this message; model, assistant, and welcome
 * prompts live in their existing destinations instead of crowding Home.
 */
export function ChatIntro({ style }: { style?: object }) {
  const theme = useTheme();

  return (
    <View style={[styles.wrap, style]}>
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
  tagline: {
    ...typography.caption1,
    letterSpacing: 0.8,
    textAlign: 'center',
  },
});
