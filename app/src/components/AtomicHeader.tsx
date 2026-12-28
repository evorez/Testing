import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme';
import { Icon } from './Icon';
import { atomicColors } from './AtomicUI';

/** Header variants used by the Models, API providers and Settings screens. */
export function AtomicHeader({
  title,
  onBack,
  backLabel = 'Back',
  onAdd,
  addLabel = 'Add',
  layout = 'inline',
  backCircle = false,
}: {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  onAdd?: () => void;
  addLabel?: string;
  layout?: 'inline' | 'stacked';
  backCircle?: boolean;
}) {
  const theme = useTheme();
  const colors = atomicColors(theme);
  const back = onBack ? (
    <Pressable
      onPress={onBack}
      hitSlop={8}
      style={[
        styles.button,
        backCircle && { backgroundColor: colors.iconWell },
      ]}
      accessibilityRole="button"
      accessibilityLabel={backLabel}
    >
      <Icon name="chevronLeft" size={25} color={colors.ink} />
    </Pressable>
  ) : null;
  const add = onAdd ? (
    <Pressable
      onPress={onAdd}
      hitSlop={8}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel={addLabel}
    >
      <Icon name="plus" size={27} color={colors.ink} />
    </Pressable>
  ) : null;

  if (layout === 'stacked') {
    return (
      <View style={[styles.stacked, { backgroundColor: colors.canvas }]}>
        {back}
        <Text style={[styles.stackedTitle, { color: colors.ink }]}>{title}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.header, { backgroundColor: colors.canvas }]}>
      {back ?? <View style={styles.spacer} />}
      <Text
        style={[styles.title, { color: colors.ink }]}
        numberOfLines={1}
      >
        {title}
      </Text>
      {add ?? <View style={styles.spacer} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 76,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  spacer: { width: 44, height: 44, flexShrink: 0 },
  title: {
    flex: 1,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -1,
  },
  stacked: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    backgroundColor: 'transparent',
  },
  stackedTitle: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -1.2,
    marginTop: spacing.xl,
  },
});
