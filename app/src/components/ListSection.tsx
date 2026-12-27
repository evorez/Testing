import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { Icon } from './Icon';

/**
 * The iOS inset-grouped list.
 *
 * On iOS a list is not a flat run of rows on the screen background: the
 * rows sit in a rounded card, the card is inset from the edges, and the
 * separators between the rows start at the text, not at the card edge.
 * A screen with several of these groups is the single most recognisable
 * thing about the platform, so the app uses it everywhere it has a list.
 *
 * `ListSection` draws the card; `ListRow` draws one row inside it and
 * draws its own separator, so the last row in a group has none.
 */

export function ListSection({
  header,
  footer,
  children,
  style,
}: {
  /** The heading above the card, set in the small all-caps iOS style. */
  header?: string;
  /** The explanatory line under the card. */
  footer?: string;
  children: React.ReactNode;
  style?: object;
}) {
  const theme = useTheme();

  return (
    <View style={[styles.section, style]}>
      {header ? (
        <Text style={[styles.header, { color: theme.inkFaint }]}>
          {header.toUpperCase()}
        </Text>
      ) : null}

      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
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
  icon?: 'chat' | 'layers' | 'compass' | 'sliders' | 'trash' | 'download' | 'plus';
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

  const content = (
    <View style={[styles.row, !last && styles.rowSeparator]}>
      {icon ? (
        <View
          style={[
            styles.iconWell,
            { backgroundColor: destructive ? theme.danger : theme.accentFill },
          ]}
        >
          <Icon name={icon} size={14} color={theme.onAccent} />
        </View>
      ) : null}

      <View style={styles.rowText}>
        <Text
          style={[styles.rowTitle, { color: labelColor }, typography.body]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {detail ? (
          <Text
            style={[styles.rowDetail, { color: theme.inkFaint }, typography.footnote]}
            numberOfLines={2}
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
          <Icon name="chevronRight" size={14} color={theme.inkFaint} />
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
        pressed && { backgroundColor: theme.surfaceSunken },
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: spacing.xl },
  header: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
    textTransform: 'uppercase',
  },
  card: {
    borderRadius: radius.md,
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
    borderBottomColor: 'rgba(60, 60, 67, 0.18)',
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
