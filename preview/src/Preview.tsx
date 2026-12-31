/**
 * The preview is the app.
 *
 * Until now this file drew its own imitation of the chat — the same
 * components, wired to made-up data, in a hand-written shell. That was
 * good enough to show what a card looks like, and not much more: the
 * thing it could not show was the *app*, because the app's own screens
 * were not the ones being rendered.
 *
 * They are now. `ChatScreen`, `ModelsScreen` and `SettingsScreen` are
 * imported from `app/src` exactly as the APK imports them, inside the
 * same providers the APK uses. The only things stubbed are the native
 * modules a browser has no answer for — the filesystem, the inference
 * engine, the document picker.
 *
 * The upshot: the Models section here syncs the real HuggingFace Hub,
 * because the browser really does fetch it. What you see in this preview
 * is what the phone draws.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ThemeProvider, useTheme } from '../../app/src/theme/ThemeProvider';
import { AppProvider, useApp } from '../../app/src/store/AppContext';
import { ChatScreen } from '../../app/src/screens/ChatScreen';
import { ModelsScreen } from '../../app/src/screens/ModelsScreen';
import { SettingsScreen } from '../../app/src/screens/SettingsScreen';
import type { SettingsCategory } from '../../app/src/screens/settingsCategories';
import { CloudScreen } from '../../app/src/screens/CloudScreen';
import { ModelPickerSheet } from '../../app/src/components/ModelPickerSheet';
import { Drawer } from '../../app/src/components/Drawer';
import { DriveGallery } from './DriveGallery';
import { CONVERSATIONS, DOWNLOADED_IDS, MODELS } from './data';

function ThemedPreview({
  mode,
  children,
}: {
  mode: 'light' | 'dark';
  children: React.ReactNode;
}) {
  const { settings } = useApp();
  return (
    <ThemeProvider
      override={mode}
      material={settings.material}
      lowPerformance={settings.lowPerformance || settings.reduceMotion}
      accentColor={settings.accentColor}
      fontScale={settings.fontScale}
    >
      {children}
    </ThemeProvider>
  );
}

type Screen =
  | 'chat'
  | 'models'
  | 'settings'
  | 'cloud'
  | 'sheet'
  | 'drawer'
  | 'drive';

const SCREENS: Array<{ key: Screen; label: string }> = [
  { key: 'chat', label: 'Chat' },
  { key: 'models', label: 'Models' },
  { key: 'settings', label: 'Settings' },
  { key: 'cloud', label: 'Cloud models' },
  { key: 'sheet', label: 'Model sheet' },
  { key: 'drawer', label: 'Drawer' },
  { key: 'drive', label: 'Drive assets' },
];

export function Preview() {
  const [screen, setScreen] = useState<Screen>('chat');
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const [cloudProviderId, setCloudProviderId] = useState<string>();
  const [settingsCategory, setSettingsCategory] =
    useState<SettingsCategory>('home');
  const openSettings = (focus?: SettingsCategory) => {
    setSettingsCategory(focus ?? 'home');
    setScreen('settings');
  };
  const openCloud = (providerId?: string) => {
    setCloudProviderId(providerId);
    setScreen('cloud');
  };
  const selectScreen = (next: Screen) => {
    if (next === 'cloud') setCloudProviderId(undefined);
    if (next === 'settings') setSettingsCategory('home');
    setScreen(next);
  };

  return (
    <AppProvider>
      <ThemedPreview mode={mode}>
        <Shell
          screen={screen}
          onSelectScreen={selectScreen}
          mode={mode}
          setMode={setMode}
        >
          <Phone>
            <View style={styles.fill}>
              {screen === 'models' ? (
                <ModelsScreen />
              ) : screen === 'settings' ? (
                <SettingsScreen
                  category={settingsCategory}
                  onOpenCategory={setSettingsCategory}
                  onBack={() => {
                    if (settingsCategory !== 'home') {
                      setSettingsCategory('home');
                    } else {
                      setScreen('chat');
                    }
                  }}
                  onOpenCloud={() => openCloud()}
                  onOpenModels={() => setScreen('models')}
                />
              ) : screen === 'cloud' ? (
                <CloudScreen
                  key={cloudProviderId ?? 'all-providers'}
                  initialProviderId={cloudProviderId}
                  onBack={() => {
                    setCloudProviderId(undefined);
                    setScreen('settings');
                  }}
                />
              ) : screen === 'drive' ? (
                <DriveGallery />
              ) : (
                <ChatScreen
                  onOpenModels={() => setScreen('models')}
                  onOpenSettings={openSettings}
                />
              )}
            </View>

            {/* The sheet and the drawer are modals — they render over the
                chat, exactly as they do on the phone. */}
            <ModelPickerSheet
              visible={screen === 'sheet'}
              models={MODELS}
              activeId={MODELS[0].id}
              downloadedIds={DOWNLOADED_IDS}
              onSelect={() => setScreen('chat')}
              onClose={() => setScreen('chat')}
              onBrowse={() => setScreen('models')}
            />

            <Drawer
              visible={screen === 'drawer'}
              conversations={CONVERSATIONS}
              activeId={CONVERSATIONS[0].id}
              onSelect={() => setScreen('chat')}
              onClose={() => setScreen('chat')}
              onNewChat={() => setScreen('chat')}
              onOpenSettings={openSettings}
              onDelete={() => {}}
            />
          </Phone>
        </Shell>
      </ThemedPreview>
    </AppProvider>
  );
}

/* ------------------------------------------------------------------ */
/* The page around the phone                                           */
/* ------------------------------------------------------------------ */

function Shell({
  children,
  screen,
  onSelectScreen,
  mode,
  setMode,
}: {
  children: React.ReactNode;
  screen: Screen;
  onSelectScreen: (s: Screen) => void;
  mode: 'light' | 'dark';
  setMode: (m: 'light' | 'dark') => void;
}) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.page,
        { backgroundColor: theme.mode === 'dark' ? '#0B0B0C' : '#EDEDED' },
      ]}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.brand, { color: theme.ink }]}>Evorez Ai</Text>
          <Text style={[styles.sub, { color: theme.inkFaint }]}>
            The real app — the same screens the APK renders
          </Text>
        </View>

        <View style={styles.headerRight}>
          <View style={[styles.segment, { backgroundColor: theme.surfaceSunken }]}>
            {(['light', 'dark'] as const).map(m => (
              <Text
                key={m}
                onPress={() => setMode(m)}
                style={[
                  styles.segmentText,
                  {
                    color: mode === m ? theme.ink : theme.inkFaint,
                    fontWeight: mode === m ? '700' : '500',
                  },
                ]}
              >
                {m === 'light' ? 'Light' : 'Dark'}
              </Text>
            ))}
          </View>

        </View>
      </View>

      <View style={styles.tabs}>
        {SCREENS.map(s => (
          <Text
            key={s.key}
            onPress={() => onSelectScreen(s.key)}
            style={[
              styles.tab,
              { backgroundColor: screen === s.key ? theme.ink : theme.surface },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                { color: screen === s.key ? theme.canvas : theme.inkSoft },
              ]}
            >
              {s.label}
            </Text>
          </Text>
        ))}
      </View>

      {children}
    </View>
  );
}

/** A phone-shaped frame with a status bar. */
function Phone({ children }: { children: React.ReactNode }) {
  const theme = useTheme();

  return (
    <View style={styles.phoneWrap}>
      <View
        testID="evorez-preview-phone"
        style={[
          styles.phone,
          { backgroundColor: theme.canvas, borderColor: theme.borderStrong },
        ]}
      >
        <View style={[styles.statusBar, { backgroundColor: theme.canvas }]}>
          <Text style={[styles.statusTime, { color: theme.ink }]}>9:41</Text>
          <View style={styles.statusIcons}>
            <View style={[styles.signal, { backgroundColor: theme.inkFaint }]} />
            <View
              style={[styles.signal, { backgroundColor: theme.inkFaint, opacity: 0.7 }]}
            />
            <View
              style={[styles.signal, { backgroundColor: theme.inkFaint, opacity: 0.4 }]}
            />
            <View style={[styles.battery, { borderColor: theme.inkFaint }]}>
              <View style={[styles.batteryFill, { backgroundColor: theme.ink }]} />
            </View>
          </View>
        </View>

        <View style={styles.phoneBody}>{children}</View>

        <View style={[styles.homeBar, { backgroundColor: theme.ink }]} />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  page: { flex: 1, padding: 24 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center',
    marginBottom: 16,
  },
  brand: { fontSize: 20, fontWeight: '700' },
  sub: { fontSize: 12.5, marginTop: 2 },
  headerRight: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  segment: { flexDirection: 'row', borderRadius: 999, padding: 3, gap: 2 },
  segmentText: { fontSize: 12.5, paddingHorizontal: 12, paddingVertical: 6 },

  tabs: {
    flexDirection: 'row',
    gap: 8,
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center',
    marginBottom: 20,
    flexWrap: 'wrap',
  },
  tab: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  tabText: { fontSize: 13, fontWeight: '600' },

  phoneWrap: { alignItems: 'center' },
  phone: {
    width: 390,
    height: 780,
    borderRadius: 42,
    borderWidth: 8,
    overflow: 'hidden',
  },
  statusBar: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
  },
  statusTime: { fontSize: 12.5, fontWeight: '600' },
  statusIcons: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  signal: { width: 3, height: 8, borderRadius: 1 },
  battery: {
    width: 20,
    height: 10,
    borderRadius: 3,
    borderWidth: 1,
    marginLeft: 4,
    justifyContent: 'center',
  },
  batteryFill: { width: 13, height: 5, borderRadius: 1, marginLeft: 2 },
  phoneBody: { flex: 1 },
  homeBar: {
    position: 'absolute',
    bottom: 6,
    alignSelf: 'center',
    width: 120,
    height: 4,
    borderRadius: 2,
    opacity: 0.85,
  },

  fill: { flex: 1 },
});
