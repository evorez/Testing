import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { glassBar, radius, spacing, typography } from '../theme';
import { Icon } from './Icon';

/** A comfortable touch target without making the bar look bulky. */
export const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * The compact chat bar.
 *
 * The model pill is the centre of attention. The menu stays on the left;
 * search/models and the settings controls stay together on the right so
 * there is no bottom navigation bar to compete with the conversation.
 */
export function ChatHeader({
  title,
  showMenu,
  onMenu,
  onPressTitle,
  onSearch,
  onFindInChat,
  onOpenControls,
  titleLabel,
}: {
  title: string;
  showMenu: boolean;
  onMenu: () => void;
  onPressTitle: () => void;
  onSearch?: () => void;
  onFindInChat?: () => void;
  onOpenControls?: () => void;
  titleLabel: string;
}) {
  const theme = useTheme();

  return (
    <View style={[styles.header, glassBar(theme, 'bottom')]}>
      {showMenu ? (
        <Pressable
          onPress={onMenu}
          hitSlop={TOUCH_SLOP}
          style={[styles.circle, { backgroundColor: theme.surfaceSunken }]}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
        >
          <Icon name="menu" size={20} color={theme.ink} />
        </Pressable>
      ) : (
        <View style={styles.circle} />
      )}

      <Pressable
        onPress={onPressTitle}
        style={[
          styles.pill,
          {
            backgroundColor: theme.surfaceSunken,
            borderColor: theme.accentBorder,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={titleLabel}
        hitSlop={TOUCH_SLOP}
      >
        <Text style={[styles.pillText, { color: theme.accent }]} numberOfLines={1}>
          {title}
        </Text>
        <Icon name="chevronDown" size={12} color={theme.inkSoft} />
      </Pressable>

      <View style={styles.controls}>
        {onFindInChat ? (
          <Pressable
            onPress={onFindInChat}
            hitSlop={TOUCH_SLOP}
            style={styles.control}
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
            style={styles.control}
            accessibilityRole="button"
            accessibilityLabel="Search models"
          >
            <Icon name="layers" size={18} color={theme.inkSoft} />
          </Pressable>
        ) : null}

        {onOpenControls ? (
          <Pressable
            onPress={onOpenControls}
            hitSlop={TOUCH_SLOP}
            style={[styles.circle, { backgroundColor: theme.surfaceSunken }]}
            accessibilityRole="button"
            accessibilityLabel="Chat controls"
          >
            <Icon name="sliders" size={18} color={theme.ink} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    minHeight: 52,
    gap: spacing.xs,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minWidth: 0,
    maxWidth: 300,
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'center',
  },
  pillText: { ...typography.footnote, fontWeight: '500', flexShrink: 1 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 0,
  },
  control: {
    width: 36,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
