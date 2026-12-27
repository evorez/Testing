import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { Icon, type IconName } from './Icon';

/**
 * The iOS navigation bar.
 *
 * Two things make it read as iOS rather than as a generic toolbar:
 *
 *   1. The **large title**. The screen's title is set in 34pt bold at the
 *      top of the content, and the compact 17pt title in the bar only
 *      appears once the content scrolls under it. That is the single most
 *      recognisable part of an iPhone screen.
 *   2. The **hairline**. A 0.5pt separator sits under the bar, and the
 *      bar itself carries no border of its own.
 *
 * The bar is 44pt tall — Apple's standard — and its controls are 44pt
 * targets, so they are easy to hit.
 */

const BAR_HEIGHT = 44;

export function NavBar({
  title,
  leading,
  trailing,
}: {
  /** The compact title shown in the bar. */
  title?: string;
  /** A control on the leading edge. */
  leading?: { icon: IconName; label: string; onPress: () => void };
  /** A control on the trailing edge. */
  trailing?: { icon: IconName; label: string; onPress: () => void };
}) {
  const theme = useTheme();

  return (
    <View style={[styles.bar, { borderBottomColor: theme.border }]}>
      <View style={styles.side}>
        {leading ? (
          <Pressable
            onPress={leading.onPress}
            hitSlop={8}
            style={styles.button}
            accessibilityRole="button"
            accessibilityLabel={leading.label}
          >
            <Icon name={leading.icon} size={22} color={theme.accent} />
          </Pressable>
        ) : null}
      </View>

      {title ? (
        <Text
          style={[styles.title, { color: theme.ink }, typography.headline]}
          numberOfLines={1}
        >
          {title}
        </Text>
      ) : null}

      <View style={[styles.side, styles.trailing]}>
        {trailing ? (
          <Pressable
            onPress={trailing.onPress}
            hitSlop={8}
            style={styles.button}
            accessibilityRole="button"
            accessibilityLabel={trailing.label}
          >
            <Icon name={trailing.icon} size={22} color={theme.accent} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * The large title that sits above a screen's content.
 *
 * iOS sets it in 34pt bold with a tight leading. It is a plain `Text`
 * rather than a heading so the screen reader reads it in place.
 */
export function LargeTitle({ children }: { children: string }) {
  const theme = useTheme();

  return (
    <Text style={[styles.largeTitle, { color: theme.ink }, typography.largeTitle]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: BAR_HEIGHT,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  side: {
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  trailing: { justifyContent: 'flex-end' },
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
  },
  largeTitle: {
    marginBottom: spacing.sm,
  },
});

/** Exported so screens can size their own bars to match. */
export const NAV_BAR_HEIGHT = BAR_HEIGHT;

/** The grouped-list corner radius, kept here so cards and bars agree. */
export const NAV_RADIUS = radius.md;
