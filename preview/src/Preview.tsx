import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ThemeProvider, useTheme } from '../../app/src/theme/ThemeProvider';
import { radius, spacing, typography } from '../../app/src/theme';
import { ChatHeader } from '../../app/src/components/ChatHeader';
import { Composer } from '../../app/src/components/Composer';
import { Drawer } from '../../app/src/components/Drawer';
import { MessageBubble } from '../../app/src/components/MessageBubble';
import { ModelPickerSheet } from '../../app/src/components/ModelPickerSheet';
import { SortChips } from '../../app/src/components/SortChips';
import { ChatIntro } from '../../app/src/components/ChatIntro';
import { Icon } from '../../app/src/components/Icon';
import { MODEL_SORTS, sortModels, type ModelSort } from '../../app/src/llama/sort';
import { DriveGallery } from './DriveGallery';
import { CONVERSATIONS, DOWNLOADED_IDS, MESSAGES, MODELS } from './data';

type Screen = 'home' | 'chat' | 'sheet' | 'drawer' | 'models' | 'drive';

const SCREENS: Array<{ key: Screen; label: string }> = [
  { key: 'home', label: 'Chat home' },
  { key: 'chat', label: 'Chat' },
  { key: 'sheet', label: 'Model sheet' },
  { key: 'drawer', label: 'Drawer' },
  { key: 'models', label: 'Models tab' },
  { key: 'drive', label: 'Drive assets' },
];

export function Preview() {
  const [screen, setScreen] = useState<Screen>('chat');
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const [material, setMaterial] = useState<'solid' | 'glass'>('solid');
  const [sort, setSort] = useState<ModelSort>('likes');
  const [input, setInput] = useState('');

  return (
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
          {screen === 'models' ? (
            <ModelsTab sort={sort} setSort={setSort} />
          ) : screen === 'home' ? (
            <ChatHome
              input={input}
              setInput={setInput}
              onOpenSheet={() => setScreen('sheet')}
            />
          ) : (
            <ChatScreen
              input={input}
              setInput={setInput}
              onOpenSheet={() => setScreen('sheet')}
            />
          )}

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
    <View style={[styles.page, { backgroundColor: theme.mode === 'dark' ? '#0B0B0C' : '#EDEDED' }]}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.brand, { color: theme.ink }]}>Evorez Ai</Text>
          <Text style={[styles.sub, { color: theme.inkFaint }]}>
            Interface preview — the real components, rendered in a browser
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
              screen === s.key
                ? { backgroundColor: theme.ink }
                : { backgroundColor: theme.surface },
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

      {screen === 'drive' ? <DriveGallery /> : children}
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
            <View style={[styles.signal, { backgroundColor: theme.inkFaint, opacity: 0.7 }]} />
            <View style={[styles.signal, { backgroundColor: theme.inkFaint, opacity: 0.4 }]} />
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
/* The screens                                                         */
/* ------------------------------------------------------------------ */

/**
 * The home screen: a mark, a question, and an empty composer.
 *
 * This is the screen Atomic Chat opens on, and the one that carries
 * most of its character, so it gets a screen of its own here.
 */
function ChatHome({
  input,
  setInput,
  onOpenSheet,
}: {
  input: string;
  setInput: (t: string) => void;
  onOpenSheet: () => void;
}) {
  const theme = useTheme();

  return (
    <View style={styles.fill}>
      <ChatHeader
        title="Llama 3.2 1B — Abliterated"
        titleLabel="Model: Llama 3.2 1B — Abliterated. Change model"
        showMenu
        onMenu={() => {}}
        onPressTitle={onOpenSheet}
        onSearch={() => {}}
      />

      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.homeContent}
        showsVerticalScrollIndicator={false}
      >
        <ChatIntro />
      </ScrollView>

      <Composer
        value={input}
        onChangeText={setInput}
        onSend={() => {}}
        busy={false}
        placeholder="Ask me anything…"
        modelLabel="Llama 3.2 1B — Abliterated"
        onPressModel={onOpenSheet}
        onPressNewChat={() => {}}
      />
    </View>
  );
}

function ChatScreen({
  input,
  setInput,
  onOpenSheet,
}: {
  input: string;
  setInput: (t: string) => void;
  onOpenSheet: () => void;
}) {
  const theme = useTheme();

  return (
    <View style={styles.fill}>
      <ChatHeader
        title="Llama 3.2 1B — Abliterated"
        titleLabel="Model: Llama 3.2 1B — Abliterated. Change model"
        showMenu
        onMenu={() => {}}
        onPressTitle={onOpenSheet}
        onSearch={() => {}}
      />

      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.messages}
        showsVerticalScrollIndicator={false}
      >
        {MESSAGES.map(m => (
          <MessageBubble key={m.id} message={m} />
        ))}
      </ScrollView>

      <Composer
        value={input}
        onChangeText={setInput}
        onSend={() => {}}
        busy={false}
        placeholder="Ask anything…"
        modelLabel="Llama 3.2 1B — Abliterated"
        onPressModel={onOpenSheet}
        onPressNewChat={() => {}}
      />

      <View style={[styles.tabBar, { borderTopColor: theme.border }]}>
        {[
          { label: 'Chat', icon: 'chat' as const },
          { label: 'Models', icon: 'layers' as const },
          { label: 'Settings', icon: 'sliders' as const },
        ].map(t => (
          <View key={t.label} style={styles.tabBarItem}>
            <Icon
              name={t.icon}
              size={21}
              color={t.label === 'Chat' ? theme.accent : theme.inkFaint}
            />
            <Text
              style={[
                styles.tabBarLabel,
                {
                  color: t.label === 'Chat' ? theme.accent : theme.inkFaint,
                  fontWeight: t.label === 'Chat' ? '600' : '500',
                },
              ]}
            >
              {t.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ModelsTab({
  sort,
  setSort,
}: {
  sort: ModelSort;
  setSort: (s: ModelSort) => void;
}) {
  const theme = useTheme();

  const sorted = sortModels(MODELS, sort, m => m.sizeBytes ?? 0);

  return (
    <View style={styles.fill}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.modelsContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.modelsTitle, { color: theme.ink }, typography.display]}>
          Models
        </Text>
        <Text style={[styles.modelsSub, { color: theme.inkFaint }, typography.bodySm]}>
          Synced with HuggingFace · {MODELS.length} models
        </Text>

        <View style={styles.modelsFilter}>
          <View
            style={[
              styles.checkbox,
              { backgroundColor: theme.accent, borderColor: theme.accent },
            ]}
          >
            <Icon name="check" size={11} color="#FFFFFF" />
          </View>
          <Text style={[styles.modelsFilterText, { color: theme.ink }, typography.bodySm]}>
            Show uncensored builds (3)
          </Text>
        </View>

        <SortChips value={sort} onChange={setSort} />

        {sorted.map(model => (
          <View
            key={model.id}
            style={[
              styles.modelCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modelCardHeader}>
              <Text style={[styles.modelName, { color: theme.ink }, typography.body]}>
                {model.name}
              </Text>
              {model.uncensored ? (
                <View style={[styles.badge, { backgroundColor: theme.emberWash }]}>
                  <Text style={[styles.badgeText, { color: theme.ember }]}>
                    UNCENSORED
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.modelMeta, { color: theme.inkFaint }]}>
              {model.params} · {model.quant} · {model.family} · {model.license}
            </Text>
            <View style={styles.modelStats}>
              <Text style={[styles.modelStat, { color: theme.inkFaint }]}>
                ~{Math.round(((model.sizeBytes ?? 0) / 1048576) * 1.5)} MB RAM
              </Text>
              <Text style={[styles.modelStat, { color: theme.inkFaint }]}>
                {(model.sizeBytes ?? 0) / 1048576 >= 1024
                  ? `${((model.sizeBytes ?? 0) / 1073741824).toFixed(1)} GB`
                  : `${Math.round((model.sizeBytes ?? 0) / 1048576)} MB`}
              </Text>
            </View>
          </View>
        ))}
      </ScrollView>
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
  messages: { paddingVertical: spacing.lg },
  // The greeting sits above the middle of the screen, the way Atomic
  // Chat's does.
  homeContent: { flexGrow: 1, justifyContent: 'center' },
  modelsContent: { padding: spacing.lg },

  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: spacing.sm,
    paddingTop: spacing.sm,
  },
  tabBarItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
    gap: 3,
    minHeight: 48,
  },
  tabBarLabel: { fontSize: 10.5 },

  modelsTitle: { marginBottom: 2 },
  modelsSub: { marginBottom: spacing.lg },
  modelsFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    marginRight: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modelsFilterText: { flex: 1 },

  modelCard: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  modelCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  modelName: { flexShrink: 1 },
  badge: { borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  modelMeta: { fontSize: 11.5, marginTop: 4 },
  modelStats: { flexDirection: 'row', gap: spacing.md, marginTop: 6 },
  modelStat: { fontSize: 11.5 },
});
