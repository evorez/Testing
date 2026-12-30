import React from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme';
import { Icon } from './Icon';
import { evorezColors } from './EvorezUI';

/** Shared header for Models, API providers and Settings. */
export function EvorezHeader({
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
  const colors = evorezColors(theme);
  const textScale = theme.textScale ?? 1;
  const back = onBack ? (
    <Pressable
      onPress={onBack}
      hitSlop={8}
      style={[styles.button, backCircle && { backgroundColor: colors.iconWell }]}
      accessibilityRole="button"
      accessibilityLabel={backLabel}
    >
      <Icon
        name={I18nManager.isRTL ? 'chevronRight' : 'chevronLeft'}
        size={25}
        color={colors.ink}
      />
    </Pressable>
  ) : (
    <View style={styles.spacer} />
  );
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
  ) : (
    <View style={styles.spacer} />
  );

  return (
    <View
      style={[
        layout === 'stacked' ? styles.stacked : styles.header,
        { backgroundColor: colors.canvas },
      ]}
    >
      {back}
      <Text
        style={[
          styles.title,
          {
            color: colors.ink,
            fontSize: 25 * textScale,
            lineHeight: 31 * textScale,
          },
        ]}
        numberOfLines={1}
      >
        {title}
      </Text>
      {add}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 64,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stacked: {
    minHeight: 64,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
    minWidth: 0,
    textAlign: 'center',
    ...typography.title2,
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
});
