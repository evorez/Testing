import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { TabBar } from './src/components/TabBar';
import { Icon, type IconName } from './src/components/Icon';
import {
  authenticateUnlock,
  biometricAvailability,
} from './src/llama/biometrics';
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

function LockScreen({
  error,
  onRetry,
}: {
  error: string | null;
  onRetry: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.lockRoot, { backgroundColor: theme.canvas }]}>
      <Icon name="shield" size={44} color={theme.accent} />
      <Text style={[styles.lockTitle, { color: theme.ink }]}>
        Evorez Ai is locked
      </Text>
      <Text style={[styles.lockBody, { color: theme.inkSoft }]}>
        Unlock with your fingerprint, face, or device PIN to continue.
        Your chats stay on this phone either way.
      </Text>
      {error ? (
        <Text style={[styles.lockBody, { color: theme.danger }]}>{error}</Text>
      ) : null}
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel="Unlock Evorez Ai"
        style={[
          styles.lockButton,
          { borderColor: theme.border, backgroundColor: theme.accentWash },
        ]}
      >
        <Text style={[styles.lockButtonText, { color: theme.accent }]}>
          Unlock
        </Text>
      </Pressable>
    </View>
  );
}

function Shell() {
  const theme = useTheme();
  const { settings, ready } = useApp();
  const [tab, setTab] = useState<Tab>('chat');

  // App lock (EV-REQ-041.1): only ever engages when the device can
  // actually show the system prompt. If it cannot, the lock is
  // skipped rather than bricking the owner's own phone.
  const lockEnabled = settings.biometricLock === true;
  const [unlocked, setUnlocked] = useState(false);
  const [lockSkipped, setLockSkipped] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);

  const attemptUnlock = useCallback(async () => {
    setLockError(null);
    try {
      const ok = await authenticateUnlock();
      if (ok) setUnlocked(true);
    } catch (err) {
      setLockError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!ready || !lockEnabled || unlocked || lockSkipped) return;
    let alive = true;
    biometricAvailability().then(availability => {
      if (!alive) return;
      if (!availability.available) {
        setLockSkipped(true);
        return;
      }
      void attemptUnlock();
    });
    return () => {
      alive = false;
    };
  }, [ready, lockEnabled, unlocked, lockSkipped, attemptUnlock]);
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

  if (lockEnabled && !unlocked && !lockSkipped) {
    return <LockScreen error={lockError} onRetry={() => void attemptUnlock()} />;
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
  lockRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 14,
  },
  lockTitle: { fontSize: 20, fontWeight: '700' },
  lockBody: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  lockButton: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 28,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: 'center',
    marginTop: 6,
  },
  lockButtonText: { fontSize: 15, fontWeight: '700' },
});
