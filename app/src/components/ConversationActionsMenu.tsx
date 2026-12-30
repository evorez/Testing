import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { glassPanel, radius, spacing } from '../theme';
import { Icon } from './Icon';
import { useReducedMotion } from '../hooks/useReducedMotion';

type ConversationMenuItem = {
  id: string;
  title: string;
  pinned?: boolean;
};

export type ConversationMenuAnchor = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ConversationMenuSize = { width: number; height: number };

const MARGIN = 12;
const GAP = 6;
const ESTIMATED_HEIGHT = 148;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

/**
 * Keep the popover attached to the tapped row while keeping every action
 * reachable on a small screen, a large-font layout, or a keyboard-short
 * landscape window. The anchor is measured in window coordinates by Drawer.
 */
export function conversationMenuPosition(
  anchor: ConversationMenuAnchor,
  menu: ConversationMenuSize,
  window: { width: number; height: number },
  insets: { top: number; bottom: number },
): { left: number; top: number; width: number } {
  const width = Math.min(260, Math.max(180, window.width - MARGIN * 2));
  const height = Math.max(ESTIMATED_HEIGHT, menu.height || 0);
  const minimumTop = insets.top + MARGIN;
  const maximumTop = Math.max(
    minimumTop,
    window.height - insets.bottom - MARGIN - height,
  );
  const below = anchor.y + anchor.height + GAP;
  const above = anchor.y - height - GAP;
  const fitsBelow = below + height <= window.height - insets.bottom - MARGIN;
  const fitsAbove = above >= minimumTop;
  const preferredTop = fitsBelow ? below : fitsAbove ? above : below;

  return {
    left: clamp(
      anchor.x,
      MARGIN,
      Math.max(MARGIN, window.width - width - MARGIN),
    ),
    top: clamp(preferredTop, minimumTop, maximumTop),
    width,
  };
}

/**
 * A row-anchored action menu. Modal supplies Android Back and focus
 * trapping; the animated surface itself uses only native-driver properties.
 */
export function ConversationActionsMenu({
  conversation,
  anchor,
  onClose,
  onTogglePin,
  onDelete,
}: {
  conversation: ConversationMenuItem;
  anchor: ConversationMenuAnchor;
  onClose: () => void;
  onTogglePin?: (id: string) => void;
  onDelete?: (id: string) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [size, setSize] = useState<ConversationMenuSize>({
    width: 260,
    height: 0,
  });
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    progress.setValue(reduceMotion ? 1 : 0);
    if (reduceMotion) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 180,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [conversation.id, progress, reduceMotion]);

  const position = conversationMenuPosition(
    anchor,
    size,
    window,
    insets,
  );
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize(previous =>
      previous.width === width && previous.height === height
        ? previous
        : { width, height },
    );
  };
  const requestDelete = () => {
    onClose();
    // The caller owns the confirmation so the menu can close before the
    // native alert is presented. This component deliberately does not
    // delete anything directly.
    onDelete?.(conversation.id);
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={styles.backdropFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close conversation menu"
        />
        <Animated.View
          onLayout={onLayout}
          accessibilityLabel="Conversation actions"
          style={[
            styles.menu,
            theme.glass ? glassPanel(theme, radius.lg) : null,
            {
              ...position,
              backgroundColor: theme.surfaceRaised,
              borderColor: theme.border,
              opacity: progress,
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [8, 0],
                  }),
                },
                {
                  scale: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.98, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <Text
            style={[styles.title, { color: theme.ink }]}
            numberOfLines={2}
          >
            {conversation.title}
          </Text>
          {onTogglePin ? (
            <Pressable
              onPress={() => {
                const id = conversation.id;
                onClose();
                onTogglePin(id);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${conversation.pinned ? 'Unpin' : 'Pin'} ${conversation.title}`}
              style={styles.action}
            >
              <Icon name="pin" size={18} color={theme.ink} />
              <Text style={[styles.actionText, { color: theme.ink }]}>
                {conversation.pinned ? 'Unpin' : 'Pin'}
              </Text>
            </Pressable>
          ) : null}
          {onDelete ? (
            <Pressable
              onPress={requestDelete}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${conversation.title}`}
              style={styles.action}
            >
              <Icon name="trash" size={18} color={theme.danger} />
              <Text style={[styles.actionText, { color: theme.danger }]}>
                Delete
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  backdropFill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  menu: {
    position: 'absolute',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.xs,
    overflow: 'hidden',
    zIndex: 1,
  },
  title: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  actionText: { fontSize: 16, lineHeight: 22 },
});
