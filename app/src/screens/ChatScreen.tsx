import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeProvider';
import { MessageBubble } from '../components/MessageBubble';
import { Composer } from '../components/Composer';
import { Drawer } from '../components/Drawer';
import { Icon } from '../components/Icon';
import { ModelPickerSheet } from '../components/ModelPickerSheet';
import { ThinkingDots } from '../components/ThinkingIndicator';
import { radius, spacing, typography } from '../theme';
import { runTurn } from '../agent/runner';
import type { ChatMessage } from '../types';
import { CATALOG } from '../llama/catalog';
import * as fs from '../llama/fs';
import { localPathFor } from '../llama/downloader';
import { getContext } from '../llama/engine';

/** Grows a small icon's touch target to 48dp without changing its size. */
const TOUCH_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

export function ChatScreen({
  onOpenDiscover,
}: {
  onOpenDiscover?: () => void;
}) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 760;

  const {
    activeMessages,
    activeConversationId,
    conversations,
    startConversation,
    selectConversation,
    deleteConversation,
    appendMessages,
    settings,
    engineStatus,
    selectedModel,
    selectedModelReady,
    customModels,
    selectModel,
    ensureModelLoaded,
    interrupt,
    isBusy,
    setIsBusy,
  } = useApp();

  const [input, setInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [liveTool, setLiveTool] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const abortRef = useRef(false);

  const allModels = useMemo(
    () => [...customModels, ...CATALOG],
    [customModels],
  );

  // Which models are already on the device. Checked lazily so we don't
  // stat every file on every render.
  const [downloadedIds, setDownloadedIds] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const present: string[] = [];
      for (const model of allModels) {
        if (await fs.exists(localPathFor(model.repo, model.file))) {
          present.push(model.id);
        }
      }
      if (!cancelled) setDownloadedIds(present);
    })();
    return () => {
      cancelled = true;
    };
  }, [allModels]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || !selectedModel || isBusy) return;

    setInput('');
    setStreamingText('');
    setLiveTool(null);
    abortRef.current = false;

    const userMessage: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: Date.now(),
    };

    const history = activeMessages;
    appendMessages([userMessage]);
    setIsBusy(true);

    try {
      let ctx = selectedModelReady ? getContext() : null;
      if (!ctx) {
        const ok = await ensureModelLoaded(selectedModel);
        if (!ok) {
          appendMessages([
            {
              id: `e_${Date.now()}`,
              role: 'assistant',
              content:
                `Could not load "${selectedModel.name}". ` +
                (engineStatus.state === 'error' ? engineStatus.message : ''),
              isError: true,
              createdAt: Date.now(),
            },
          ]);
          return;
        }
        ctx = getContext();
      }

      if (!ctx) {
        appendMessages([
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            content: 'No model context available.',
            isError: true,
            createdAt: Date.now(),
          },
        ]);
        return;
      }

      const produced = await runTurn({
        ctx,
        history,
        userInput: text,
        settings,
        toolCtx: {
          sandboxRoot: fs.DocumentDirectoryPath,
          allowNetwork: settings.allowNetworkTools,
        },
        events: {
          onDelta: piece => {
            if (abortRef.current) return;
            setStreamingText(prev => prev + piece);
          },
          onToolStart: call => setLiveTool(call.name),
          onToolEnd: () => setLiveTool(null),
        },
      });

      if (abortRef.current) {
        const partial = produced.find(
          m => m.role === 'assistant' && m.content.length > 0,
        );
        appendMessages([
          partial ?? {
            id: `a_${Date.now()}`,
            role: 'assistant' as const,
            content: '(stopped)',
            createdAt: Date.now(),
          },
        ]);
      } else {
        appendMessages(produced);
      }
    } catch (err) {
      appendMessages([
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: `Error: ${(err as Error).message}`,
          isError: true,
          createdAt: Date.now(),
        },
      ]);
    } finally {
      setStreamingText('');
      setLiveTool(null);
      setIsBusy(false);
    }
  }, [
    input,
    isBusy,
    selectedModel,
    selectedModelReady,
    activeMessages,
    appendMessages,
    ensureModelLoaded,
    settings,
    setIsBusy,
    engineStatus,
  ]);

  const stop = useCallback(async () => {
    abortRef.current = true;
    await interrupt();
  }, [interrupt]);

  const data = useMemo(() => {
    const list = [...activeMessages];
    if (streamingText) {
      list.push({
        id: '__streaming__',
        role: 'assistant',
        content: streamingText,
        createdAt: Date.now(),
      });
    }
    return list;
  }, [activeMessages, streamingText]);

  const statusLine = useMemo(() => {
    if (isBusy) return liveTool ? `running ${liveTool}…` : 'thinking…';
    if (engineStatus.state === 'loading') {
      return `loading ${engineStatus.name}…`;
    }
    if (engineStatus.state === 'error') return engineStatus.message;
    return null;
  }, [isBusy, liveTool, engineStatus]);

  /** What the header shows in the middle: the model, the way ChatGPT does. */
  const headerTitle = useMemo(() => {
    if (isBusy) return 'thinking…';
    if (engineStatus.state === 'loading') return `loading ${engineStatus.name}…`;
    if (engineStatus.state === 'error') return 'problem';
    return selectedModel?.name ?? 'Evorez Ai';
  }, [isBusy, engineStatus, selectedModel]);

  const handleNewChat = () => {
    startConversation();
    setDrawerOpen(false);
  };

  const handlePickModel = async (model: (typeof allModels)[number]) => {
    setPickerOpen(false);
    await selectModel(model);
    await ensureModelLoaded(model);
  };

  const drawer = (
    <Drawer
      visible={drawerOpen}
      conversations={conversations.map(c => ({
        id: c.id,
        title: c.title,
        updatedAt: c.updatedAt,
      }))}
      activeId={activeConversationId ?? undefined}
      onSelect={id => {
        selectConversation(id);
        setDrawerOpen(false);
      }}
      onClose={() => setDrawerOpen(false)}
      onNewChat={handleNewChat}
      onDelete={deleteConversation}
    />
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.canvas }]} edges={['top']}>
      {wide ? (
        <View style={styles.wideRow}>
          {drawer}
          <View style={styles.wideMain}>{chatBody()}</View>
        </View>
      ) : (
        <>
          {drawer}
          {chatBody()}
        </>
      )}

      <ModelPickerSheet
        visible={pickerOpen}
        models={allModels}
        activeId={selectedModel?.id}
        downloadedIds={downloadedIds}
        onSelect={handlePickModel}
        onClose={() => setPickerOpen(false)}
        onBrowse={onOpenDiscover}
      />
    </SafeAreaView>
  );

  function chatBody() {
    return (
      <View style={styles.column}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          {!wide ? (
            <Pressable
              onPress={() => setDrawerOpen(true)}
              hitSlop={TOUCH_SLOP}
              style={styles.menuButton}
              accessibilityRole="button"
              accessibilityLabel="Open menu"
            >
              <Icon name="menu" size={20} color={theme.ink} />
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => setPickerOpen(true)}
            style={styles.headerCenter}
            accessibilityRole="button"
            accessibilityLabel={`Model: ${selectedModel?.name ?? 'none'}. Change model`}
            hitSlop={TOUCH_SLOP}
          >
            <Text style={[styles.headerTitle, { color: theme.ink }]} numberOfLines={1}>
              {headerTitle}
            </Text>
            <Icon name="chevronDown" size={14} color={theme.inkFaint} />
          </Pressable>

          {onOpenDiscover ? (
            <Pressable
              onPress={onOpenDiscover}
              hitSlop={TOUCH_SLOP}
              style={styles.menuButton}
              accessibilityRole="button"
              accessibilityLabel="Search models"
            >
              <Icon name="search" size={19} color={theme.ink} />
            </Pressable>
          ) : (
            <View style={styles.menuButton} />
          )}
        </View>

        {statusLine ? (
          <View style={[styles.statusRow, { backgroundColor: theme.canvas }]}>
            <Text style={[styles.status, { color: theme.inkFaint }]} numberOfLines={2}>
              {statusLine}
            </Text>
          </View>
        ) : null}

        <FlatList
          ref={listRef}
          data={data}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <MessageBubble
              message={item}
              streaming={item.id === '__streaming__'}
            />
          )}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: true })
          }
          keyboardDismissMode="interactive"
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: theme.ink }, typography.display]}>
                Your own AI, on your phone
              </Text>
              <Text style={[styles.emptyBody, { color: theme.inkSoft }, typography.body]}>
                Every token is generated on this device. No account, no API key,
                no usage meter. Pick a model and start talking.
              </Text>
              {!selectedModel ? (
                <Pressable
                  onPress={() => setPickerOpen(true)}
                  style={[
                    styles.emptyButton,
                    { backgroundColor: theme.accent },
                  ]}
                >
                  <Text style={[styles.emptyButtonText, { color: theme.onAccent }]}>
                    Choose a model
                  </Text>
                </Pressable>
              ) : null}
            </View>
          }
          ListFooterComponent={
            isBusy && !streamingText ? (
              <ThinkingDots label={liveTool ?? undefined} />
            ) : undefined
          }
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
        >
          <Composer
            value={input}
            onChangeText={setInput}
            onSend={send}
            onStop={stop}
            canStop
            busy={isBusy}
            disabled={!selectedModel}
            placeholder={
              selectedModel ? 'Ask anything…' : 'Choose a model to begin'
            }
            modelLabel={selectedModel?.name}
            onPressModel={() => setPickerOpen(true)}
            onPressNewChat={handleNewChat}
          />
        </KeyboardAvoidingView>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  column: { flex: 1 },
  wideRow: { flex: 1, flexDirection: 'row' },
  wideMain: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    minHeight: 44,
  },
  headerTitle: { fontSize: 15, fontWeight: '600', maxWidth: '80%' },
  menuButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    // 44dp so the icon is an easy target on a phone.
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },

  statusRow: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  status: { fontSize: 12 },

  listContent: { paddingVertical: spacing.lg, flexGrow: 1 },

  empty: { padding: spacing.xl, alignItems: 'center', marginTop: spacing.xxl },
  emptyTitle: { textAlign: 'center', marginBottom: spacing.sm },
  emptyBody: { textAlign: 'center', maxWidth: 340, lineHeight: 22 },
  emptyButton: {
    marginTop: spacing.lg,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  emptyButtonText: { fontWeight: '700', fontSize: 14 },
});
