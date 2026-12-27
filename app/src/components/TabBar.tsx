import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme';
import { Icon, type IconName } from './Icon';

/**
 * The iOS tab bar.
 *
 * Four destinations, an icon above a short label, the selected one
 * tinted with the accent and the rest in the secondary label colour.
 * iOS keeps the bar at 49pt plus the bottom safe area, and separates it
 * from the content with a hairline rather than a shadow.
 */
export function TabBar({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{
    key: string;
    label: string;
    icon: IconName;
    accessibility: string;
  }>;
  value: string;
  onChange: (key: string) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: theme.canvas,
          borderTopColor: theme.border,
          // The bar sits on the home indicator's inset.
          paddingBottom: Math.max(insets.bottom, spacing.sm),
        },
      ]}
    >
      {tabs.map(tab => {
        const active = tab.key === value;
        return (
          <Pressable
            key={tab.key}
            style={styles.tab}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityLabel={tab.accessibility}
            accessibilityState={{ selected: active }}
          >
            <Icon
              name={tab.icon}
              size={24}
              color={active ? theme.accent : theme.inkFaint}
            />
            <Text
              style={[
                styles.label,
                { color: active ? theme.accent : theme.inkFaint },
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    // 48dp so every destination is an easy target.
    minHeight: 48,
  },
  label: { ...typography.caption2, fontSize: 10.5, fontWeight: '500' },
});
