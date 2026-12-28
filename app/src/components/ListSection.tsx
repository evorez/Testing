import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { Icon, type IconName } from './Icon';

/**
 * The grouped list.
 *
 * A list is not a flat run of rows on the screen background: the rows sit
 * in a rounded card, the card is inset from the edges, and the separators
 * between the rows start at the text, not at the card edge.
 *
 * The card is soft grey rather than white, so the list reads as a quiet
 * surface sitting on the canvas instead of a bright block. `ListSection`
 * draws the card; `ListRow` draws one row inside it and draws its own
 * separator, so the last row in a group has none.
 *
 * The icon wells follow iOS: a rounded square in a colour of its own,
 * with the glyph knocked out of it in white. Each icon keeps its colour
 * across the app, the way the Settings app does — the picture is a
 * landmark, not decoration.
 */

/** The colour each icon wears in a list row. */
const ICON_COLORS: Partial<Record<IconName, string>> = {
  chat: '#34C759',
  layers: '#FF9F0A',
  compass: '#0A84FF',
  sliders: '#8E8E93',
  trash: '#FF3B30',
  download: '#0A84FF',
  plus: '#34C759',
  cloud: '#0A84FF',
  chevronLeft: '#0A84FF',
  chevronRight: '#8E8E93',
  key: '#FFB800',
  bolt: '#FF9F0A',
  person: '#5E5CE6',
  shield: '#34C759',
  cpu: '#8E8E93',
  sparkle: '#FF375F',
  menu: '#0A84FF',
  search: '#8E8E93',
  send: '#0A84FF',
  pencil: '#0A84FF',
  close: '#FF3B30',
  check: '#34C759',
  stop: '#FF3B30',
  refresh: '#8E8E93',
};

export function ListSection({
  header,
  footer,
  children,
  style,
  hidden,
}: {
  /** The heading above the card, set in the small all-caps iOS style. */
  header?: string;
  /** The explanatory line under the card. */
  footer?: string;
  children: React.ReactNode;
  style?: object;
  /** Settings search (040.3): render nothing when filtered out. */
  hidden?: boolean;
}) {
  const theme = useTheme();

  if (hidden) return null;

  return (
    <View style={[styles.section, style]}>
      {header ? (
        <Text style={[styles.header, { color: theme.inkFaint }]}>{header}</Text>
      ) : null}

      <View
        style={[
          styles.card,
          { backgroundColor: theme.surfaceSunken, borderColor: theme.border },
        ]}
      >
        {children}
      </View>

      {footer ? (
        <Text style={[styles.footer, { color: theme.inkFaint }]}>{footer}</Text>
      ) : null}
    </View>
  );
}

export function ListRow({
  title,
  detail,
  value,
  icon,
  onPress,
  destructive,
  accessory,
  last,
  children,
}: {
  /** The main label. */
  title: string;
  /** A second line under the label. */
  detail?: string;
  /** The value on the trailing edge, in the secondary colour. */
  value?: string;
  /** A glyph on the leading edge. */
  icon?: IconName;
  onPress?: () => void;
  /** Draws the label in the destructive colour. */
  destructive?: boolean;
  /** Replaces the trailing chevron with something else. */
  accessory?: React.ReactNode;
  /** The last row of a group has no separator under it. */
  last?: boolean;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  const labelColor = destructive ? theme.danger : theme.ink;
  const iconColor = destructive ? theme.danger : ICON_COLORS[icon ?? 'sliders'];

  const content = (
    <View
      style={[
        styles.row,
        !last && [styles.rowSeparator, { borderBottomColor: theme.border }],
      ]}
    >
      {icon ? (
        <View style={[styles.iconWell, { backgroundColor: iconColor }]}>
          <Icon name={icon} size={16} color="#FFFFFF" />
        </View>
      ) : null}

      <View style={styles.rowText}>
        <Text
          style={[styles.rowTitle, { color: labelColor }, typography.body]}
          numberOfLines={2}
        >
          {title}
        </Text>
        {detail ? (
          <Text
            style={[styles.rowDetail, { color: theme.inkFaint }, typography.footnote]}
            numberOfLines={3}
          >
            {detail}
          </Text>
        ) : null}
      </View>

      {value ? (
        <Text
          style={[styles.rowValue, { color: theme.inkSoft }, typography.body]}
          numberOfLines={1}
        >
          {value}
        </Text>
      ) : null}

      {children}

      {accessory ??
        (onPress ? (
          <Icon name="chevronRight" size={15} color={theme.inkFaint} />
        ) : null)}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        pressed && { backgroundColor: theme.accentWash },
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: spacing.xl },
  header: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
    marginBottom: spacing.sm,
    marginLeft: spacing.sm,
    textTransform: 'uppercase',
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  footer: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.sm,
    marginHorizontal: spacing.xs,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },

  rowSeparator: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1 },
  rowTitle: {},
  rowDetail: { marginTop: 2 },
  rowValue: { maxWidth: '45%' },

  iconWell: {
    width: 29,
    height: 29,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
