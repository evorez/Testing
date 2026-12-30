import React, { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EvorezRow, EvorezSection } from '../components/EvorezUI';
import { Icon } from '../components/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing } from '../theme';
import { type SettingsCategory } from './settingsCategories';

type HomeItem = {
  title: string;
  detail?: string;
  icon: import('../components/Icon').IconName;
  category?: SettingsCategory;
  action?: () => void;
};

type HomeGroup = {
  title: string;
  items: HomeItem[];
};

/**
 * A small, intentional Settings index. Every visible destination has a real
 * route or action; legacy routes remain available without duplicate cards.
 */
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
        title: 'Assistant',
        items: [
          {
            title: 'Assistant settings',
            detail: 'Agent mode · Agents · Persona · Personal memory',
            icon: 'person',
            category: 'assistant',
          },
        ],
      },
      {
        title: 'Models',
        items: [
          ...(onOpenModels
            ? [
                {
                  title: 'Local models',
                  detail: 'Downloaded and imported GGUF models',
                  icon: 'cpu' as const,
                  action: onOpenModels,
                },
              ]
            : []),
          { title: 'Cloud models', icon: 'cloud', category: 'cloud' },
          ...(onOpenCloud
            ? [
                {
                  title: 'API providers',
                  icon: 'key' as const,
                  action: onOpenCloud,
                },
              ]
            : []),
          { title: 'Cloud spending', icon: 'cloud', category: 'spending' },
          {
            title: 'Download settings',
            detail: 'Speed limit and mobile-data policy',
            icon: 'download',
            category: 'downloads',
          },
        ],
      },
      {
        title: 'Model & Performance',
        items: [
          {
            title: 'Model settings',
            detail: 'Profiles · Generation · Model memory · Context · Downloads · Model Doctor',
            icon: 'cpu',
            category: 'modelPerformance',
          },
        ],
      },
      {
        title: 'Personal',
        items: [
          { title: 'Appearance', icon: 'sparkle', category: 'appearance' },
          { title: 'Voice', icon: 'speaker', category: 'voice' },
          { title: 'Knowledge', icon: 'document', category: 'knowledge' },
          {
            title: 'Privacy & security',
            icon: 'shield',
            category: 'privacy',
          },
        ],
      },
      {
        title: 'System',
        items: [
          {
            title: 'Backup & restore',
            detail: 'Secret-free settings and local data',
            icon: 'refresh',
            category: 'backup',
          },
          {
            title: 'Storage',
            detail: 'Models, documents and exports',
            icon: 'document',
            category: 'storage',
          },
          {
            title: 'Advanced',
            detail: 'Notifications and runtime shortcuts',
            icon: 'sliders',
            category: 'app',
          },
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
          `${group.title} ${item.title} ${item.detail ?? ''}`
            .toLowerCase()
            .includes(q),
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
              detail={item.detail}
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
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: spacing.sm,
    fontSize: 16,
  },
  empty: {
    fontSize: 15,
    lineHeight: 22,
    paddingVertical: spacing.xl,
    textAlign: 'center',
  },
});
