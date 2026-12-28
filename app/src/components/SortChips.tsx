import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { MODEL_SORTS, type ModelSort } from '../llama/sort';
import { radius, spacing } from '../theme';

/**
 * The sort control on the Models tab.
 *
 * Four orders, and the two that matter most to somebody with a phone are
 * first: *Low RAM first* puts the models that fit anywhere at the top,
 * *High RAM first* puts the best ones there.
 *
 * The control is one muted track with the selected segment lifted out of
 * it, and the labels centred — the same segmented control Atomic Chat
 * puts above its model list. The order itself is in the accessible name,
 * so a screen reader announces "Low RAM first, selected" rather than
 * just the chip's position.
 */
export function SortChips({
  value,
  onChange,
}: {
  value: ModelSort;
  onChange: (sort: ModelSort) => void;
}) {
  const theme = useTheme();

  return (
    <View
      style={[styles.track, { backgroundColor: theme.surfaceSunken }]}
      accessibilityRole="radiogroup"
    >
      {MODEL_SORTS.map((option, index) => {
        const active = option.key === value;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityHint={option.hint}
            // The control is drawn at iOS's 32pt, but Android asks for a
            // 48dp target. hitSlop grows the target without changing how
            // the segmented control looks.
            hitSlop={{ top: 8, bottom: 8 }}
            style={[
              styles.chip,
              index > 0 && {
                borderLeftWidth: StyleSheet.hairlineWidth,
                borderLeftColor: theme.border,
              },
            ]}
          >
            {active ? (
              <View
                style={[styles.selection, { backgroundColor: theme.canvas }]}
              />
            ) : null}
            <Text
              style={[
                styles.chipText,
                {
                  color: active ? theme.ink : theme.inkSoft,
                  fontWeight: active ? '500' : '400',
                },
              ]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: 2,
    overflow: 'hidden',
  },
  chip: {
    flex: 1,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  chipText: { fontSize: 12.5 },
  // The selection sits behind the label: it is drawn first so the text
  // stays on top of it.
  selection: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.md - 1,
  },
});
