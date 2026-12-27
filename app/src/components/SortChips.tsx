import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { MODEL_SORTS, type ModelSort } from '../llama/sort';
import { radius, spacing } from '../theme';

/** Grows a small chip's touch target to 48dp without changing its size. */
const TOUCH_SLOP = { top: 8, bottom: 8, left: 4, right: 4 };

/**
 * The sort control on the Models tab.
 *
 * Four orders, and the two that matter most to somebody with a phone are
 * first: *Low RAM first* puts the models that fit anywhere at the top,
 * *High RAM first* puts the best ones there.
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
    <View style={styles.sortRow}>
      <Text style={[styles.sortLabel, { color: theme.inkFaint }]}>SORT</Text>
      {MODEL_SORTS.map(option => {
        const active = option.key === value;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            style={[
              styles.sortChip,
              {
                backgroundColor: active ? theme.accentWash : 'transparent',
                borderColor: active ? theme.accentBorder : theme.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityHint={option.hint}
            hitSlop={TOUCH_SLOP}
          >
            <Text
              style={[
                styles.sortChipText,
                { color: active ? theme.accent : theme.inkSoft },
              ]}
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
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  sortLabel: {
    fontSize: 10.5,
    letterSpacing: 1,
    fontWeight: '800',
    marginRight: spacing.xs,
  },
  sortChip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    // 44dp tall so the chip is an easy target.
    paddingVertical: 12,
    justifyContent: 'center',
  },
  sortChipText: { fontSize: 12.5, fontWeight: '600' },
});
