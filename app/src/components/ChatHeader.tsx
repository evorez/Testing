import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme';
import { Icon } from './Icon';

/** A comfortable touch target without making the bar look bulky. */
export const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * Minimal chat chrome: history, a plain conversation title, and existing
 * find/persona destinations. Model selection deliberately has no pill here.
 */
export const ChatHeader = memo(function ChatHeaderView({
  title,
  showMenu,
  onMenu,
  onFindInChat,
  onPressPersona,
}: {
  title: string;
  showMenu: boolean;
  onMenu: () => void;
  onFindInChat?: () => void;
  onPressPersona?: () => void;
}) {
  const theme = useTheme();
  const textScale = theme.textScale ?? 1;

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

      <View style={styles.titleWrap}>
        <Text
          style={[
            styles.title,
            typography.headline,
            {
              color: theme.ink,
              fontSize: 20 * textScale,
              lineHeight: 26 * textScale,
            },
          ]}
          numberOfLines={1}
          accessibilityLabel={`Conversation: ${title}`}
        >
          {title}
        </Text>
      </View>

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
    width: 44,
    alignItems: 'flex-start',
  },
  leadingWithoutMenu: { width: 0 },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: { flex: 1, minWidth: 0, alignItems: 'center' },
  title: { flexShrink: 1, fontWeight: '600', textAlign: 'center' },
  controls: {
    minWidth: 44,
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
