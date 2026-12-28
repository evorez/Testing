import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { glassBar, radius, spacing, typography } from '../theme';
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
 * The model is a *pill*: a rounded outline with the name inside it and
 * a chevron, the way Atomic Chat puts its model selector in the corner
 * of the thread. The bar itself carries no chrome beyond a hairline, so
 * the pill is the only thing that draws the eye.
 */
export function ChatHeader({
  title,
  showMenu,
  onMenu,
  onPressTitle,
  onSearch,
  onFindInChat,
  onConversationMap,
  titleLabel,
}: {
  /** What the middle of the bar says. */
  title: string;
  /** The drawer button is only there when there is no permanent sidebar. */
  showMenu: boolean;
  onMenu: () => void;
  onPressTitle: () => void;
  onSearch?: () => void;
  /** Toggle find-in-this-chat. Separate from model search. */
  onFindInChat?: () => void;
  /** Open the conversation map (V2 section 28). */
  onConversationMap?: () => void;
  /** The spoken label for the middle control. */
  titleLabel: string;
}) {
  const theme = useTheme();

  return (
    <View style={[styles.header, glassBar(theme, 'bottom')]}>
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
      ) : (
        <View style={styles.menuButton} />
      )}

      <Pressable
        onPress={onPressTitle}
        style={[styles.pill, { borderColor: theme.border }]}
        accessibilityRole="button"
        accessibilityLabel={titleLabel}
        hitSlop={TOUCH_SLOP}
      >
        <Text style={[styles.pillText, { color: theme.ink }]} numberOfLines={1}>
          {title}
        </Text>
        <Icon name="chevronDown" size={12} color={theme.inkFaint} />
      </Pressable>

      <View style={styles.spacer} />

      {onConversationMap ? (
        <Pressable
          onPress={onConversationMap}
          hitSlop={TOUCH_SLOP}
          style={styles.menuButton}
          accessibilityRole="button"
          accessibilityLabel="Conversation map"
        >
          <Icon name="layers" size={17} color={theme.inkSoft} />
        </Pressable>
      ) : null}

      {onFindInChat ? (
        <Pressable
          onPress={onFindInChat}
          hitSlop={TOUCH_SLOP}
          style={styles.menuButton}
          accessibilityRole="button"
          accessibilityLabel="Find in this chat"
        >
          <Icon name="search" size={17} color={theme.inkSoft} />
        </Pressable>
      ) : null}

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
    // Atomic Chat's page header is 3rem; a touch taller than the old 44
    // because the pill inside it is 32 tall plus its padding.
    height: 48,
  },
  spacer: { flex: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '62%',
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillText: { ...typography.footnote, fontWeight: '500', flexShrink: 1 },
  menuButton: {
    // 44dp so the icon is an easy target on a phone.
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
