import React, { useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { TabBar } from './src/components/TabBar';
import type { IconName } from './src/components/Icon';
import { ChatScreen } from './src/screens/ChatScreen';
import { DiscoverScreen } from './src/screens/DiscoverScreen';
import { ModelsScreen } from './src/screens/ModelsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { radius, typography } from './src/theme';

type Tab = 'chat' | 'discover' | 'models' | 'settings';

const TABS: Array<{
  key: Tab;
  label: string;
  icon: IconName;
  accessibility: string;
}> = [
  { key: 'chat', label: 'Chat', icon: 'chat', accessibility: 'Chat' },
  {
    key: 'discover',
    label: 'Discover',
    icon: 'compass',
    accessibility: 'Discover models on HuggingFace',
  },
  { key: 'models', label: 'Models', icon: 'layers', accessibility: 'Your models' },
  {
    key: 'settings',
    label: 'Settings',
    icon: 'sliders',
    accessibility: 'Settings',
  },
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

      <TabBar tabs={TABS} value={tab} onChange={key => setTab(key as Tab)} />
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
});

export { radius, typography };
