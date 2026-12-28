import React, { useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { TabBar } from './src/components/TabBar';
import type { IconName } from './src/components/Icon';
import { ChatScreen } from './src/screens/ChatScreen';
import { ModelsScreen } from './src/screens/ModelsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { CloudScreen } from './src/screens/CloudScreen';

type Tab = 'chat' | 'models' | 'settings';

const TABS: Array<{
  key: Tab;
  label: string;
  icon: IconName;
  accessibility: string;
}> = [
  { key: 'chat', label: 'Chat', icon: 'chat', accessibility: 'Chat' },
  {
    key: 'models',
    label: 'Models',
    icon: 'layers',
    accessibility: 'Models — yours, and everything on HuggingFace',
  },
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
  // The cloud providers are pushed on top of the tabs, the way iOS
  // pushes a detail screen — the tab bar is not there, because a pushed
  // screen covers the whole thing.
  const [cloudOpen, setCloudOpen] = useState(false);

  if (cloudOpen) {
    return (
      <View style={[styles.root, { backgroundColor: theme.canvas }]}>
        <CloudScreen onBack={() => setCloudOpen(false)} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.canvas }]}>
      <View style={styles.body}>
        {tab === 'chat' ? (
          <ChatScreen onOpenModels={() => setTab('models')} />
        ) : null}
        {tab === 'models' ? <ModelsScreen /> : null}
        {tab === 'settings' ? (
          <SettingsScreen
            onOpenCloud={() => setCloudOpen(true)}
            onOpenModels={() => setTab('models')}
          />
        ) : null}
      </View>

      <TabBar tabs={TABS} value={tab} onChange={key => setTab(key as Tab)} />
    </View>
  );
}

function Themed() {
  const { settings } = useApp();
  return (
    <ThemeProvider
      override={settings.theme === 'system' ? null : settings.theme}
      material={settings.material}
    >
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
