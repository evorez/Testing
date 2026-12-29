import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { ChatScreen } from './src/screens/ChatScreen';
import { ModelsScreen } from './src/screens/ModelsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { CloudScreen } from './src/screens/CloudScreen';
import type { SettingsCategory } from './src/screens/settingsCategories';

type Screen = 'chat' | 'models' | 'settings';
type SettingsFocus = 'persona' | 'agents' | undefined;

function Shell() {
  const theme = useTheme();
  const [screen, setScreen] = useState<Screen>('chat');
  const [cloudOpen, setCloudOpen] = useState(false);
  const [cloudProviderId, setCloudProviderId] = useState<string>();
  const [settingsCategory, setSettingsCategory] =
    useState<SettingsCategory>('home');
  const [settingsVisit, setSettingsVisit] = useState(0);
  const [modelsMounted, setModelsMounted] = useState(false);

  const openSettings = useCallback((focus?: SettingsFocus) => {
    setSettingsCategory(focus ?? 'home');
    setSettingsVisit(value => value + 1);
    setScreen('settings');
  }, []);
  const openModels = useCallback(() => {
    // Once a download can be started here, keep this screen mounted while
    // another screen is visible. Its native handles and queue subscriptions
    // must survive navigation; hiding a view is not the same as unmounting.
    setModelsMounted(true);
    setScreen('models');
  }, []);
  const openCloud = useCallback((providerId?: string) => {
    setCloudProviderId(providerId);
    setCloudOpen(true);
  }, []);

  useEffect(() => {
    if (screen !== 'settings' && !cloudOpen) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (cloudOpen) {
          setCloudOpen(false);
          setCloudProviderId(undefined);
          return true;
        }
        if (settingsCategory !== 'home') {
          setSettingsCategory('home');
          return true;
        }
        setScreen('chat');
        return true;
      },
    );
    return () => subscription.remove();
  }, [screen, settingsCategory, cloudOpen]);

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
              onOpenCloud={() => openCloud()}
            />
          </View>
        ) : null}
        {screen === 'settings' ? (
          <SettingsScreen
            key={settingsVisit}
            category={settingsCategory}
            onOpenCategory={setSettingsCategory}
            onBack={() => setScreen('chat')}
            onOpenCloud={() => openCloud()}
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
          <CloudScreen
            key={cloudProviderId ?? 'all-providers'}
            initialProviderId={cloudProviderId}
            onBack={() => {
              setCloudOpen(false);
              setCloudProviderId(undefined);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function Themed() {
  const { settings } = useApp();
  const preset =
    settings.theme === 'porcelain' ||
    settings.theme === 'amoled' ||
    settings.theme === 'midnight' ||
    settings.theme === 'aurora'
      ? settings.theme
      : undefined;
  const override =
    settings.theme === 'light' || settings.theme === 'dark'
      ? settings.theme
      : null;
  return (
    <ThemeProvider
      override={override}
      preset={preset}
      lowPerformance={settings.lowPerformance || settings.reduceMotion}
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
