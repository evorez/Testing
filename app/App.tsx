import React, { useState } from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { ChatScreen } from './src/screens/ChatScreen';
import { DiscoverScreen } from './src/screens/DiscoverScreen';
import { ModelsScreen } from './src/screens/ModelsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { radius, spacing, typography } from './src/theme';

type Tab = 'chat' | 'discover' | 'models' | 'settings';

const TABS: Array<{ key: Tab; label: string; icon: string }> = [
  { key: 'chat', label: 'Chat', icon: '💬' },
  { key: 'discover', label: 'Discover', icon: '⌕' },
  { key: 'models', label: 'Models', icon: '◈' },
  { key: 'settings', label: 'Settings', icon: '⚙' },
];

function Shell() {
  const theme = useTheme();
  const [tab, setTab] = useState<Tab>('chat');

  return (
    <View style={[styles.root, { backgroundColor: theme.canvas }]}>
      <View style={styles.body}>
        {tab === 'chat' ? (
          <ChatScreen onOpenDiscover={() => setTab('discover')} />
        ) : null}
        {tab === 'discover' ? <DiscoverScreen /> : null}
        {tab === 'models' ? (
          <ModelsScreen onOpenDiscover={() => setTab('discover')} />
        ) : null}
        {tab === 'settings' ? <SettingsScreen /> : null}
      </View>

      <View
        style={[
          styles.tabBar,
          {
            backgroundColor: theme.canvas,
            borderTopColor: theme.border,
          },
        ]}
      >
        {TABS.map(t => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              style={styles.tab}
              onPress={() => setTab(t.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[
                  styles.tabIcon,
                  { color: active ? theme.accent : theme.inkFaint },
                ]}
              >
                {t.icon}
              </Text>
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: active ? theme.accent : theme.inkFaint,
                    fontWeight: active ? '700' : '500',
                  },
                ]}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Themed() {
  const { settings } = useApp();
  return (
    <ThemeProvider override={settings.theme === 'system' ? null : settings.theme}>
      <Shell />
    </ThemeProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <AppProvider>
        <Themed />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: spacing.sm,
    paddingTop: spacing.sm,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  tabIcon: { fontSize: 17 },
  tabLabel: { fontSize: 10.5, marginTop: 2 },
});

export { radius, typography };
