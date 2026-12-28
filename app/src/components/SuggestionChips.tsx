import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing } from '../theme';

const SUGGESTIONS = [
  'Write professionally',
  'Surprise me',
  'Learn Spanish',
  'Plan a trip',
];

/** A short horizontal row of prompts, just above the composer. */
export function SuggestionChips({
  onChoose,
}: {
  onChoose: (text: string) => void;
}) {
  const theme = useTheme();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
    >
      {SUGGESTIONS.map(text => (
        <Pressable
          key={text}
          onPress={() => onChoose(text)}
          accessibilityRole="button"
          accessibilityLabel={`Use suggestion: ${text}`}
          style={[styles.chip, { backgroundColor: theme.surfaceSunken }]}
        >
          <Text style={[styles.label, { color: theme.ink }]}>{text}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 44,
    justifyContent: 'center',
  },
  label: { fontSize: 14, fontWeight: '500' },
});
