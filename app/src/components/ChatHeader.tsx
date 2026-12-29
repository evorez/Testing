import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { Icon } from './Icon';

/** A comfortable touch target without making the bar look bulky. */
export const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * The home-screen toolbar.
 *
 * There are deliberately only four destinations here: the conversation
 * menu, the model picker, Find in chat, and Persona. Models, Agents and
 * Settings remain reachable from the drawer; the old models/settings
 * icons are not duplicated in this bar. The search glyph is the existing
 * toolbar control for finding text in the current chat, not a new web
 * action.
 *
 * The leading and trailing zones have the same width so the model pill
 * stays centred on a phone instead of drifting towards the smaller menu.
 */
export const ChatHeader = memo(function ChatHeaderView({
  title,
  showMenu,
  onMenu,
  onPressTitle,
  onFindInChat,
  onPressPersona,
  titleLabel,
}: {
  title: string;
  showMenu: boolean;
  onMenu: () => void;
  onPressTitle: () => void;
  onFindInChat?: () => void;
  onPressPersona?: () => void;
  titleLabel: string;
}) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: theme.canvas,
          borderBottomColor: theme.border,
        },
      ]}
    >
      <View style={[styles.leading, !showMenu && styles.leadingWithoutMenu]}>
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
        ) : null}
      </View>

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

        {onPressPersona ? (
          <Pressable
            onPress={onPressPersona}
            hitSlop={TOUCH_SLOP}
            style={[styles.circle, { backgroundColor: theme.surfaceSunken }]}
            accessibilityRole="button"
            accessibilityLabel="Persona settings"
          >
            <Icon name="person" size={18} color={theme.ink} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    minHeight: 56,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  leading: {
    width: 88,
    alignItems: 'flex-start',
  },
  leadingWithoutMenu: { width: 44 },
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
    height: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'center',
  },
  pillText: { ...typography.footnote, fontWeight: '500', flexShrink: 1 },
  controls: {
    width: 88,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  control: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
