import React, { useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { ChatScreen } from './src/screens/ChatScreen';
import { ModelsScreen } from './src/screens/ModelsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { CloudScreen } from './src/screens/CloudScreen';

type Screen = 'chat' | 'models' | 'settings';
type SettingsFocus = 'persona' | 'agents' | undefined;

function Shell() {
  const theme = useTheme();
  const [screen, setScreen] = useState<Screen>('chat');
  const [cloudOpen, setCloudOpen] = useState(false);
  const [settingsFocus, setSettingsFocus] = useState<SettingsFocus>();
  const [settingsVisit, setSettingsVisit] = useState(0);
  const [modelsMounted, setModelsMounted] = useState(false);

  const openSettings = (focus?: SettingsFocus) => {
    setSettingsFocus(focus);
    setSettingsVisit(value => value + 1);
    setScreen('settings');
  };
  const openModels = () => {
    // Once a download can be started here, keep this screen mounted while
    // another screen is visible. Its native handles and queue subscriptions
    // must survive navigation; hiding a view is not the same as unmounting.
    setModelsMounted(true);
    setScreen('models');
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.canvas }]}>
      <View style={styles.body}>
        {screen === 'chat' ? (
          <ChatScreen
            onOpenModels={openModels}
            onOpenSettings={openSettings}
          />
        ) : null}
        {modelsMounted ? (
          <View style={[styles.models, screen !== 'models' && styles.hidden]}>
            <ModelsScreen
              onBack={() => setScreen('chat')}
              onOpenSettings={() => openSettings()}
              onOpenCloud={() => setCloudOpen(true)}
            />
          </View>
        ) : null}
        {screen === 'settings' ? (
          <SettingsScreen
            key={`${settingsVisit}-${settingsFocus ?? 'all'}`}
            initialFocus={settingsFocus}
            onBack={() => setScreen('chat')}
            onOpenCloud={() => setCloudOpen(true)}
            onOpenModels={openModels}
          />
        ) : null}
      </View>
      {cloudOpen ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: theme.canvas },
          ]}
        >
          <CloudScreen onBack={() => setCloudOpen(false)} />
        </View>
      ) : null}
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
  models: { flex: 1 },
  hidden: { display: 'none' },
});
