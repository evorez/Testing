import React from 'react';
import { View } from 'react-native';
import { EvorezRow, EvorezSection } from '../components/EvorezUI';
import type { IconName } from '../components/Icon';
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

/**
 * A short index of destinations. Every row opens a screen; none of the
 * settings controls are hidden in one long, automatically-scrolled page.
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
  const open = (category: SettingsCategory) => () => onOpenCategory(category);
  const groups: HomeGroup[] = [
    {
      title: 'Personal',
      items: [
        { title: 'Persona', icon: 'person', category: 'persona' },
        { title: 'Agents', icon: 'sparkle', category: 'agents' },
        { title: 'Agent mode', icon: 'sliders', category: 'agentMode' },
        { title: 'App preferences', icon: 'sliders', category: 'app' },
        { title: 'Appearance', icon: 'sparkle', category: 'appearance' },
      ],
    },
    {
      title: 'Models',
      items: [
        { title: 'Local models', icon: 'cpu', action: onOpenModels },
        { title: 'Cloud models', icon: 'cloud', category: 'cloud' },
        { title: 'Generation', icon: 'bolt', category: 'generation' },
        { title: 'Performance', icon: 'cpu', category: 'performance' },
      ],
    },
    {
      title: 'Tools',
      items: [
        { title: 'Benchmark', icon: 'refresh', category: 'benchmark' },
        { title: 'Model Doctor', icon: 'shield', category: 'doctor' },
        { title: 'Voice', icon: 'speaker', category: 'voice' },
        { title: 'Knowledge', icon: 'document', category: 'knowledge' },
        { title: 'Personal memory', icon: 'heart', category: 'memory' },
        { title: 'Context', icon: 'sliders', category: 'context' },
        { title: 'Model memory', icon: 'cpu', category: 'modelMemory' },
        { title: 'Cloud spending', icon: 'cloud', category: 'spending' },
      ],
    },
    {
      title: 'About',
      items: [
        { title: 'About Evorez Ai', icon: 'document', category: 'about' },
      ],
    },
  ];

  // Keep the provider editor as a direct destination as well as the
  // Cloud models category's Providers row.
  if (onOpenCloud) {
    groups[1].items.splice(2, 0, {
      title: 'API providers',
      icon: 'key',
      action: onOpenCloud,
    });
  }

  return (
    <View accessibilityLabel="Settings home">
      {groups.map(group => (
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
