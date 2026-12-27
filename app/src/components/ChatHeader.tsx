import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme';
import { Icon } from './Icon';

/**
 * Grows a small icon's touch target to 48dp without changing its size.
 */
export const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * The top bar of the chat screen.
 *
 * Three controls, and all three of them have to do something — this is
 * the bar that used to be three dead ends:
 *
 *   ☰        opens the conversation drawer
 *   <model>  opens the model sheet
 *   🔍       opens the HuggingFace browser
 *
 * On iOS the leading and trailing controls are tinted toolbar buttons
 * with no chrome of their own, and the title in the middle is the
 * *compact* title — 17pt semibold, centred, sitting on a hairline under
 * the bar. The 44pt bar height and 44pt buttons are Apple's standards.
 */
export function ChatHeader({
  title,
  showMenu,
  onMenu,
  onPressTitle,
  onSearch,
  titleLabel,
}: {
  /** What the middle of the bar says. */
  title: string;
  /** The drawer button is only there when there is no permanent sidebar. */
  showMenu: boolean;
  onMenu: () => void;
  onPressTitle: () => void;
  onSearch?: () => void;
  /** The spoken label for the middle control. */
  titleLabel: string;
}) {
  const theme = useTheme();

  return (
    <View style={[styles.header, { borderBottomColor: theme.border }]}>
      {showMenu ? (
        <Pressable
          onPress={onMenu}
          hitSlop={TOUCH_SLOP}
          style={styles.menuButton}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
        >
          <Icon name="menu" size={22} color={theme.accent} />
        </Pressable>
      ) : (
        <View style={styles.menuButton} />
      )}

      <Pressable
        onPress={onPressTitle}
        style={styles.headerCenter}
        accessibilityRole="button"
        accessibilityLabel={titleLabel}
        hitSlop={TOUCH_SLOP}
      >
        <Text style={[styles.headerTitle, { color: theme.ink }]} numberOfLines={1}>
          {title}
        </Text>
        <Icon name="chevronDown" size={13} color={theme.inkFaint} />
      </Pressable>

      {onSearch ? (
        <Pressable
          onPress={onSearch}
          hitSlop={TOUCH_SLOP}
          style={styles.menuButton}
          accessibilityRole="button"
          accessibilityLabel="Search models"
        >
          <Icon name="search" size={21} color={theme.accent} />
        </Pressable>
      ) : (
        <View style={styles.menuButton} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    // A 44pt bar, matching Apple's navigation bar.
    height: 44,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  headerTitle: { ...typography.headline, maxWidth: '80%' },
  menuButton: {
    // 44dp so the icon is an easy target on a phone.
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
