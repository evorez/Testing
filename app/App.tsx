import React, { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  Modal,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { ChatScreen } from './src/screens/ChatScreen';
import { ModelsScreen } from './src/screens/ModelsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { CloudScreen } from './src/screens/CloudScreen';
import type { SettingsCategory } from './src/screens/settingsCategories';

type SettingsFocus = SettingsCategory | undefined;
type Route =
  | { screen: 'chat' }
  | { screen: 'models' }
  | { screen: 'settings'; category: SettingsCategory }
  | { screen: 'cloud'; providerId?: string };

function Shell() {
  const theme = useTheme();
  const [routes, setRoutes] = useState<Route[]>([{ screen: 'chat' }]);
  // Keep the Models screen mounted after its first visit so native download
  // handles and queue subscriptions survive navigation to another screen.
  const [modelsMounted, setModelsMounted] = useState(false);
  const route = routes[routes.length - 1] ?? { screen: 'chat' as const };
  // Cloud is an overlay. Keep the route below it mounted behind the overlay,
  // just as it was before the navigation stack was introduced.
  const bodyRoute =
    route.screen === 'cloud' && routes.length > 1
      ? routes[routes.length - 2]
      : route;
  const cloudOpen = route.screen === 'cloud';
  const cloudProviderId =
    route.screen === 'cloud' ? route.providerId : undefined;
  const modelsBackLabel =
    route.screen === 'models' &&
    routes.length > 1 &&
    routes[routes.length - 2].screen === 'settings'
      ? 'Back to Settings'
      : 'Back to Chat';
  const cloudBackLabel =
    bodyRoute.screen === 'models'
      ? 'Back to Models'
      : bodyRoute.screen === 'chat'
        ? 'Back to Chat'
        : 'Back to Settings';

  const pop = useCallback(() => {
    setRoutes(current =>
      current.length > 1 ? current.slice(0, -1) : current,
    );
  }, []);

  const openSettings = useCallback((focus?: SettingsFocus) => {
    setRoutes(current => {
      const next: Route[] = [
        ...current,
        { screen: 'settings', category: 'home' },
      ];
      // A focused Settings shortcut has Settings home as its previous step.
      if (focus) next.push({ screen: 'settings', category: focus });
      return next;
    });
  }, []);

  const openModels = useCallback(() => {
    setModelsMounted(true);
    setRoutes(current =>
      current[current.length - 1]?.screen === 'models'
        ? current
        : [...current, { screen: 'models' }],
    );
  }, []);

  const openCloud = useCallback((providerId?: string) => {
    setRoutes(current => [...current, { screen: 'cloud', providerId }]);
  }, []);

  const openCategory = useCallback((category: SettingsCategory) => {
    setRoutes(current => [...current, { screen: 'settings', category }]);
  }, []);

  const changeCloudProvider = useCallback((providerId: string | null) => {
    setRoutes(current => {
      const currentRoute = current[current.length - 1];
      if (currentRoute.screen !== 'cloud') return current;
      const nextRoute: Route = {
        screen: 'cloud',
        providerId: providerId ?? undefined,
      };
      return [...current.slice(0, -1), nextRoute];
    });
  }, []);

  const requestCloudBack = useCallback(() => {
    if (cloudProviderId) {
      // Provider detail is one step above the provider list.
      changeCloudProvider(null);
    } else {
      pop();
    }
  }, [cloudProviderId, changeCloudProvider, pop]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        const current = routes[routes.length - 1];
        // Let Android exit only when there is genuinely nowhere to go back
        // to. Every other visible step consumes one Back event.
        if (
          !current ||
          (current.screen === 'chat' && routes.length === 1)
        ) {
          return false;
        }
        if (current.screen === 'cloud') {
          requestCloudBack();
          return true;
        }
        pop();
        return true;
      },
    );
    return () => subscription.remove();
  }, [routes, pop, requestCloudBack]);

  return (
    <View style={[styles.root, { backgroundColor: theme.canvas }]}>
      <View
        style={styles.body}
        collapsable={false}
        pointerEvents={cloudOpen ? 'none' : 'auto'}
        importantForAccessibility={
          cloudOpen ? 'no-hide-descendants' : 'auto'
        }
      >
        {bodyRoute.screen === 'chat' ? (
          <ChatScreen
            onOpenModels={openModels}
            onOpenSettings={openSettings}
          />
        ) : null}
        {modelsMounted ? (
          <View
            style={[
              styles.models,
              bodyRoute.screen !== 'models' && styles.hidden,
            ]}
          >
            <ModelsScreen
              onBack={pop}
              backLabel={modelsBackLabel}
              onOpenSettings={() => openSettings('downloads')}
              onOpenCloud={() => openCloud()}
            />
          </View>
        ) : null}
        {bodyRoute.screen === 'settings' ? (
          <SettingsScreen
            category={bodyRoute.category}
            onOpenCategory={openCategory}
            onBack={pop}
            onOpenCloud={() => openCloud()}
            onOpenModels={openModels}
          />
        ) : null}
      </View>
      {cloudOpen ? (
        <Modal
          visible={cloudOpen}
          animationType="none"
          transparent={false}
          backdropColor={theme.canvas}
          statusBarTranslucent
          onRequestClose={requestCloudBack}
        >
          <View
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.canvas }]}
          >
            <CloudScreen
              providerId={cloudProviderId}
              onProviderChange={changeCloudProvider}
              backLabel={cloudBackLabel}
              onBack={pop}
            />
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function Themed() {
  const { settings } = useApp();
  const override =
    settings.theme === 'light' || settings.theme === 'dark'
      ? settings.theme
      : null;
  return (
    <ThemeProvider
      override={override}
      lowPerformance={settings.lowPerformance || settings.reduceMotion}
      material={settings.material}
      accentColor={settings.accentColor}
      fontScale={settings.fontScale}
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
