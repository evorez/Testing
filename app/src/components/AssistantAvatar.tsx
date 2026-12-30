import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { AgentPreset } from '../store/agents';
import { Icon, type IconName } from './Icon';

/** A small, original vector-style avatar made from the app's view icons. */
const AVATARS: Record<string, { icon: IconName; color: string }> = {
  'builtin-niko': { icon: 'person', color: '#5E5CE6' },
  'builtin-forge': { icon: 'cpu', color: '#0A84FF' },
  'builtin-atlas': { icon: 'compass', color: '#34C759' },
  'builtin-nova': { icon: 'sparkle', color: '#FF375F' },
  'builtin-scholar': { icon: 'document', color: '#FF9F0A' },
  'builtin-cipher': { icon: 'shield', color: '#8E8E93' },
};

export function AssistantAvatar({
  agent,
  size = 40,
  backgroundColor,
  color,
}: {
  agent: AgentPreset | null;
  size?: number;
  backgroundColor: string;
  color: string;
}) {
  const builtinAvatar = agent ? AVATARS[agent.id] : undefined;
  const avatar = agent?.avatar
    ? { icon: agent.avatar, color }
    : builtinAvatar;
  const icon = avatar?.icon ?? (agent ? 'sparkle' : 'chat');
  const tint = avatar?.color ?? color;
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size * 0.32,
          backgroundColor,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name={icon} size={size * 0.52} color={tint} />
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
});
