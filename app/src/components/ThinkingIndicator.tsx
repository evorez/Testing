import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';

/**
 * "Thinking" indicator.
 *
 * Models with a reasoning channel expose their thought process; for those we
 * show a collapsible thinking block. For plain models we show a gentle
 * three-dot pulse so the UI doesn't look frozen while tokens stream in.
 */
export function ThinkingDots({ label }: { label?: string }) {
  const theme = useTheme();
  const dots = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];

  useEffect(() => {
    const animations = dots.map((dot, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 160),
          Animated.timing(dot, {
            toValue: 1,
            duration: 420,
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0,
            duration: 420,
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    animations.forEach(a => a.start());
    return () => animations.forEach(a => a.stop());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.row}>
      {dots.map((dot, i) => (
        <Animated.View
          key={i}
          style={[
            styles.dot,
            {
              backgroundColor: theme.inkFaint,
              opacity: dot.interpolate({
                inputRange: [0, 1],
                outputRange: [0.25, 1],
              }),
              transform: [
                {
                  scale: dot.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.8, 1.15],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
      {label ? (
        <Text style={[styles.label, { color: theme.inkFaint }]}>{label}</Text>
      ) : null}
    </View>
  );
}

/**
 * Collapsible reasoning block. ChatGPT shows "Thought for Ns" with the
 * reasoning collapsed by default.
 */
export function ThinkingBlock({
  content,
  elapsedSeconds,
}: {
  content: string;
  elapsedSeconds?: number;
}) {
  const theme = useTheme();
  const [expanded, setExpanded] = React.useState(false);

  const summary = elapsedSeconds
    ? `Thought for ${elapsedSeconds}s`
    : 'Thinking…';

  return (
    <View style={styles.thinkWrap}>
      <Text
        style={[styles.thinkSummary, { color: theme.inkFaint }]}
        onPress={() => setExpanded(e => !e)}
        suppressHighlighting
      >
        {summary}
        {expanded ? '  ▴' : '  ▾'}
      </Text>
      {expanded ? (
        <View
          style={[
            styles.thinkBody,
            { borderLeftColor: theme.border, backgroundColor: theme.surfaceSunken },
          ]}
        >
          <Text style={[styles.thinkText, { color: theme.inkSoft }]}>
            {content}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 4 },
  label: { fontSize: 12.5, marginLeft: spacing.sm },

  thinkWrap: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  thinkSummary: { fontSize: 12.5, fontWeight: '600', paddingVertical: 4 },
  thinkBody: {
    borderLeftWidth: 2,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginTop: spacing.xs,
  },
  thinkText: { ...typography.bodySm, fontStyle: 'italic' },
});
