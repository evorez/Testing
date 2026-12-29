import React, { memo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { CLOUD_PROVIDERS } from '../llama/cloud/providers';

/**
 * Shortcuts to the providers that already exist in Settings → Cloud models.
 *
 * These are provider entries, not a new MCP server or a connection status.
 * Tapping one opens the same provider editor used by the cloud screen; the
 * key and endpoint stay in the existing settings store.
 */
export const ConnectorBar = memo(function ConnectorBarView({
  cloudProviders,
  onOpenProvider,
  bottomInset = 0,
}: {
  cloudProviders: Record<string, { apiKey?: string }>;
  onOpenProvider: (providerId: string) => void;
  bottomInset?: number;
}) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: theme.canvas,
          borderTopColor: theme.border,
          paddingBottom: spacing.sm + bottomInset,
        },
      ]}
    >
      <View style={styles.heading}>
        <Text style={[styles.title, { color: theme.inkSoft }]}>
          MCP connectors
        </Text>
        <Text style={[styles.subtitle, { color: theme.inkFaint }]}>
          Provider shortcuts · not MCP servers
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.entries}
      >
        {CLOUD_PROVIDERS.map(provider => {
          const configured = !!cloudProviders[provider.id]?.apiKey?.trim();
          return (
            <Pressable
              key={provider.id}
              onPress={() => onOpenProvider(provider.id)}
              style={[
                styles.entry,
                {
                  backgroundColor: theme.surfaceSunken,
                  borderColor: theme.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${provider.name} connector settings`}
              accessibilityHint={
                configured
                  ? 'Open the configured provider settings'
                  : 'Open provider settings to add a key'
              }
              hitSlop={4}
            >
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: configured ? theme.success : theme.inkFaint },
                ]}
              />
              <Text
                style={[styles.entryText, { color: theme.ink }]}
                numberOfLines={1}
              >
                {provider.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.xs,
  },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  title: { ...typography.caption, fontWeight: '700', flexShrink: 0 },
  subtitle: { ...typography.caption2, flexShrink: 1 },
  entries: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  entry: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  entryText: { ...typography.bodySm, fontWeight: '500' },
});
