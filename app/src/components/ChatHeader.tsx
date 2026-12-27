import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme';
import { Icon } from './Icon';

/**
 * Grows a small icon's touch target to 48dp without changing its size.
 */
export const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * The top bar of the chat screen.
 *
 * Three controls, and all three of them have to do something — this is the
 * bar that used to be three dead ends:
 *
 *   ☰        opens the conversation drawer
 *   <model>  opens the model sheet
 *   🔍       opens the HuggingFace browser
 *
 * The model name sits in the middle the way ChatGPT puts it, and it is a
 * button, not a label.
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
          <Icon name="menu" size={20} color={theme.ink} />
        </Pressable>
      ) : null}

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
        <Icon name="chevronDown" size={14} color={theme.inkFaint} />
      </Pressable>

      {onSearch ? (
        <Pressable
          onPress={onSearch}
          hitSlop={TOUCH_SLOP}
          style={styles.menuButton}
          accessibilityRole="button"
          accessibilityLabel="Search models"
        >
          <Icon name="search" size={19} color={theme.ink} />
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
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    minHeight: 44,
  },
  headerTitle: { fontSize: 15, fontWeight: '600', maxWidth: '80%' },
  menuButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    // 44dp so the icon is an easy target on a phone.
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
