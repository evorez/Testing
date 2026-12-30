import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import type { Theme } from '../theme';
import { spacing } from '../theme';
import { Icon, type IconName } from './Icon';

/** The neutral, iOS-like palette used by the Evorez Ai reference UI. */
export function evorezColors(theme: Theme) {
  const dark = theme.mode === 'dark';
  return {
    canvas: dark ? '#000000' : '#F2F2F7',
    card: dark ? '#141414' : '#FFFFFF',
    field: dark ? '#1C1C1E' : '#E9E9EB',
    selected: dark ? '#48484A' : '#D1D1D6',
    iconWell: dark ? '#2C2C2E' : '#E5E5EA',
    separator: dark ? '#2C2C2E' : '#D1D1D6',
    ink: dark ? '#FFFFFF' : '#000000',
    secondary: dark ? '#AEAEB2' : '#3C3C43',
    tertiary: dark ? '#8E8E93' : '#6C6C70',
    danger: dark ? '#FF6961' : '#FF3B30',
  };
}

export function EvorezSection({
  title,
  children,
  style,
}: {
  title?: string;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  const colors = evorezColors(theme);
  const textScale = theme.textScale ?? 1;
  return (
    <View style={[styles.section, style]}>
      {title ? (
        <Text
          style={[
            styles.sectionTitle,
            {
              color: colors.secondary,
              fontSize: 14 * textScale,
              lineHeight: 20 * textScale,
            },
          ]}
        >
          {title}
        </Text>
      ) : null}
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        {children}
      </View>
    </View>
  );
}

export function EvorezRow({
  title,
  detail,
  value,
  icon,
  iconLabel,
  iconLabelColor,
  onPress,
  last,
  destructive,
  accessory,
  external,
  children,
}: {
  title: string;
  detail?: string;
  value?: string;
  icon?: IconName;
  /** A plain-text provider mark when a glyph is not available. */
  iconLabel?: string;
  iconLabelColor?: string;
  onPress?: () => void;
  last?: boolean;
  destructive?: boolean;
  accessory?: React.ReactNode;
  external?: boolean;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  const colors = evorezColors(theme);
  const textScale = theme.textScale ?? 1;
  const content = (
    <View
      style={[
        styles.row,
        !last && [
          styles.separator,
          { borderBottomColor: colors.separator },
        ],
      ]}
    >
      {icon || iconLabel ? (
        <View style={[styles.iconWell, { backgroundColor: colors.iconWell }]}>
          {iconLabel ? (
            <Text
              style={[
                styles.iconLabel,
                { color: iconLabelColor ?? (destructive ? colors.danger : colors.ink) },
              ]}
            >
              {iconLabel}
            </Text>
          ) : (
            <Icon
              name={icon!}
              size={22}
              color={destructive ? colors.danger : colors.ink}
            />
          )}
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text
          style={[
            styles.rowTitle,
            {
              color: destructive ? colors.danger : colors.ink,
              fontSize: 17 * textScale,
              lineHeight: 22 * textScale,
            },
          ]}
          numberOfLines={2}
        >
          {title}
        </Text>
        {detail ? (
          <Text
            style={[
              styles.rowDetail,
              {
                color: colors.secondary,
                fontSize: 14 * textScale,
                lineHeight: 19 * textScale,
              },
            ]}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      {value ? (
          <Text
            style={[
              styles.rowValue,
              {
                color: colors.secondary,
                fontSize: 16 * textScale,
                lineHeight: 21 * textScale,
              },
            ]}
          >
            {value}
        </Text>
      ) : null}
      {children}
      {/* Settings rows communicate interactivity through press feedback,
          grouping and typography rather than disclosure chevrons. */}
      {accessory}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={external ? 'Opens an external link' : undefined}
      style={({ pressed }) => pressed && { opacity: 0.65 }}
    >
      {content}
    </Pressable>
  );
}

export function EvorezBadge({
  label,
  color,
  outlined = false,
}: {
  label: string;
  color: string;
  outlined?: boolean;
}) {
  const theme = useTheme();
  const colors = evorezColors(theme);
  return (
    <View
      style={[
        styles.badge,
        outlined
          ? { borderColor: colors.tertiary }
          : { backgroundColor: colors.iconWell, borderColor: 'transparent' },
      ]}
    >
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: spacing.xl },
  sectionTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    marginBottom: spacing.sm,
    marginLeft: spacing.sm,
  },
  card: { borderRadius: 20, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth },
  iconWell: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconLabel: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 17, lineHeight: 22, fontWeight: '400' },
  rowDetail: { fontSize: 14, lineHeight: 19, marginTop: 2 },
  rowValue: { fontSize: 16, lineHeight: 21, maxWidth: '38%' },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 13, lineHeight: 17, fontWeight: '500' },
});
