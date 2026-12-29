import React, { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EvorezRow, EvorezSection } from '../components/EvorezUI';
import { Icon, type IconName } from '../components/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing } from '../theme';
import { type SettingsCategory } from './settingsCategories';

type HomeItem = {
  title: string;
  icon: IconName;
  category?: SettingsCategory;
  action?: () => void;
};

type HomeGroup = {
  title: string;
  items: HomeItem[];
};

/** The Settings index: five destinations, with every existing route kept. */
export function SettingsHome({
  onOpenCategory,
  onOpenModels,
  onOpenCloud,
}: {
  onOpenCategory: (category: SettingsCategory) => void;
  onOpenModels?: () => void;
  onOpenCloud?: () => void;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const open = (category: SettingsCategory) => () => onOpenCategory(category);

  const groups = useMemo<HomeGroup[]>(() => {
    const result: HomeGroup[] = [
      {
        title: 'Personal',
        items: [
          { title: 'Persona', icon: 'person', category: 'persona' },
          { title: 'Agents', icon: 'sparkle', category: 'agents' },
          { title: 'Agent mode', icon: 'sliders', category: 'agentMode' },
          { title: 'Appearance', icon: 'sparkle', category: 'appearance' },
        ],
      },
      {
        title: 'AI & Models',
        items: [
          { title: 'Local models', icon: 'cpu', action: onOpenModels },
          { title: 'Cloud models', icon: 'cloud', category: 'cloud' },
          ...(onOpenCloud
            ? [{ title: 'API providers', icon: 'key' as const, action: onOpenCloud }]
            : []),
          { title: 'Generation', icon: 'bolt', category: 'generation' },
          { title: 'Performance', icon: 'cpu', category: 'performance' },
          { title: 'Cloud spending', icon: 'cloud', category: 'spending' },
        ],
      },
      {
        title: 'Intelligence',
        items: [
          { title: 'Benchmark', icon: 'refresh', category: 'benchmark' },
          { title: 'Model Doctor', icon: 'shield', category: 'doctor' },
          { title: 'Voice', icon: 'speaker', category: 'voice' },
          { title: 'Knowledge', icon: 'document', category: 'knowledge' },
          { title: 'Personal memory', icon: 'heart', category: 'memory' },
          { title: 'Context', icon: 'sliders', category: 'context' },
          { title: 'Model memory', icon: 'cpu', category: 'modelMemory' },
        ],
      },
      {
        title: 'System',
        items: [
          { title: 'App preferences', icon: 'sliders', category: 'app' },
          { title: 'Notifications', icon: 'bell', category: 'app' },
          { title: 'Remote access', icon: 'shield', category: 'app' },
        ],
      },
      {
        title: 'About',
        items: [
          { title: 'About Evorez Ai', icon: 'document', category: 'about' },
        ],
      },
    ];
    return result;
  }, [onOpenCloud, onOpenModels]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map(group => ({
        ...group,
        items: group.items.filter(item =>
          `${group.title} ${item.title}`.toLowerCase().includes(q),
        ),
      }))
      .filter(group => group.items.length > 0);
  }, [groups, query]);

  return (
    <View accessibilityLabel="Settings home">
      <View
        style={[
          styles.search,
          { backgroundColor: theme.surfaceSunken, borderColor: theme.border },
        ]}
      >
        <Icon name="search" size={19} color={theme.inkSoft} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search settings"
          placeholderTextColor={theme.inkFaint}
          accessibilityLabel="Search settings"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.searchInput, { color: theme.ink }]}
        />
        {query ? (
          <Pressable
            onPress={() => setQuery('')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear settings search"
          >
            <Icon name="close" size={17} color={theme.inkSoft} />
          </Pressable>
        ) : null}
      </View>

      {filtered.length === 0 ? (
        <Text style={[styles.empty, { color: theme.inkSoft }]}>
          No settings match “{query.trim()}”.
        </Text>
      ) : null}

      {filtered.map(group => (
        <EvorezSection key={group.title} title={group.title}>
          {group.items.map((item, index) => (
            <EvorezRow
              key={item.title}
              title={item.title}
              icon={item.icon}
              onPress={
                item.action ?? (item.category ? open(item.category) : undefined)
              }
              last={index === group.items.length - 1}
            />
          ))}
        </EvorezSection>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: spacing.sm, fontSize: 16 },
  empty: { fontSize: 15, lineHeight: 22, paddingVertical: spacing.xl, textAlign: 'center' },
});
