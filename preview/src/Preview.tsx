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
import { AppProvider } from '../../app/src/store/AppContext';
import { ChatScreen } from '../../app/src/screens/ChatScreen';
import { ModelsScreen } from '../../app/src/screens/ModelsScreen';
import { SettingsScreen } from '../../app/src/screens/SettingsScreen';
import { CloudScreen } from '../../app/src/screens/CloudScreen';
import { ModelPickerSheet } from '../../app/src/components/ModelPickerSheet';
import { Drawer } from '../../app/src/components/Drawer';
import { TabBar } from '../../app/src/components/TabBar';
import type { IconName } from '../../app/src/components/Icon';
import { DriveGallery } from './DriveGallery';
import { CONVERSATIONS, DOWNLOADED_IDS, MODELS } from './data';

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

/** The tabs the app itself has. */
const TABS: Array<{
  key: 'chat' | 'models' | 'settings';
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
  { key: 'settings', label: 'Settings', icon: 'sliders', accessibility: 'Settings' },
];

export function Preview() {
  const [screen, setScreen] = useState<Screen>('chat');
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const [material, setMaterial] = useState<'solid' | 'glass'>('solid');

  return (
    <AppProvider>
      <ThemeProvider override={mode} material={material}>
        <Shell
          screen={screen}
          setScreen={setScreen}
          mode={mode}
          setMode={setMode}
          material={material}
          setMaterial={setMaterial}
        >
          <Phone>
            <View style={styles.fill}>
              {screen === 'models' ? (
                <ModelsScreen />
              ) : screen === 'settings' ? (
                <SettingsScreen onOpenCloud={() => setScreen('cloud')} />
              ) : screen === 'cloud' ? (
                <CloudScreen onBack={() => setScreen('settings')} />
              ) : screen === 'drive' ? (
                <DriveGallery />
              ) : (
                <ChatScreen onOpenModels={() => setScreen('models')} />
              )}
            </View>

            {/* The app's own tab bar, with the glass material on it. */}
            {screen === 'chat' || screen === 'models' || screen === 'settings' ? (
              <TabBar
                tabs={TABS}
                value={screen === 'models' || screen === 'settings' ? screen : 'chat'}
                onChange={key => setScreen(key)}
              />
            ) : null}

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
              onDelete={() => {}}
            />
          </Phone>
        </Shell>
      </ThemeProvider>
    </AppProvider>
  );
}

/* ------------------------------------------------------------------ */
/* The page around the phone                                           */
/* ------------------------------------------------------------------ */

function Shell({
  children,
  screen,
  setScreen,
  mode,
  setMode,
  material,
  setMaterial,
}: {
  children: React.ReactNode;
  screen: Screen;
  setScreen: (s: Screen) => void;
  mode: 'light' | 'dark';
  setMode: (m: 'light' | 'dark') => void;
  material: 'solid' | 'glass';
  setMaterial: (m: 'solid' | 'glass') => void;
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

          <View style={[styles.segment, { backgroundColor: theme.surfaceSunken }]}>
            {(['solid', 'glass'] as const).map(m => (
              <Text
                key={m}
                onPress={() => setMaterial(m)}
                style={[
                  styles.segmentText,
                  {
                    color: material === m ? theme.ink : theme.inkFaint,
                    fontWeight: material === m ? '700' : '500',
                  },
                ]}
              >
                {m === 'solid' ? 'Solid' : 'Glass'}
              </Text>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.tabs}>
        {SCREENS.map(s => (
          <Text
            key={s.key}
            onPress={() => setScreen(s.key)}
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
