import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeProvider';
import { MessageBubble } from '../components/MessageBubble';
import { Composer } from '../components/Composer';
import { Drawer } from '../components/Drawer';
import { ChatHeader } from '../components/ChatHeader';
import { ModelPickerSheet } from '../components/ModelPickerSheet';
import { ThinkingDots } from '../components/ThinkingIndicator';
import { ChatIntro } from '../components/ChatIntro';
import { radius, spacing } from '../theme';
import { runCloudTurn, runTurn } from '../agent/runner';
import type { ChatMessage, ModelEntry } from '../types';
import { CATALOG } from '../llama/catalog';
import * as fs from '../llama/fs';
import { modelLocalPath } from '../llama/downloader';
import { getContext } from '../llama/engine';
import { CLOUD_PROVIDERS, cloudModelEntry } from '../llama/cloud/providers';

export function ChatScreen({
  onOpenModels,
}: {
  /** Opens the Models section, where the Hub is browsed. */
  onOpenModels?: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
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
    cloudProviders,
  } = useApp();

  const [input, setInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [liveTool, setLiveTool] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const abortRef = useRef(false);
  // The signal a cloud turn watches, so that Stop actually stops the
  // request rather than only hiding the text that has arrived.
  const cloudSignalRef = useRef<{ aborted: boolean } | null>(null);

  /**
   * The cloud models the person has set up.
   *
   * One per provider, on the model that provider was left pointing at.
   * They join the local models in the picker, so a cloud model is
   * picked the same way a downloaded one is.
   */
  const cloudModels = useMemo(() => {
    const out: ModelEntry[] = [];
    for (const [providerId, config] of Object.entries(cloudProviders ?? {})) {
      if (!config?.apiKey?.trim()) continue;
      const modelId = config.model?.trim();
      if (!modelId) continue;
      out.push(cloudModelEntry(providerId, modelId));
    }
    return out;
  }, [cloudProviders]);

  const cloudIds = useMemo(
    () => cloudModels.map(m => m.id),
    [cloudModels],
  );

  const allModels = useMemo(
    () => [...cloudModels, ...customModels, ...CATALOG],
    [cloudModels, customModels],
  );

  // Which models are already on the device. Checked lazily so we don't
  // stat every file on every render.
  const [downloadedIds, setDownloadedIds] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const present: string[] = [];
      for (const model of allModels) {
        if (model.cloud) continue;
        if (await fs.exists(modelLocalPath(model))) {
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
      // A cloud model does not live on this phone, so there is no
      // context to load — the request goes out to the provider
      // instead.
      if (selectedModel.cloud) {
        const provider = cloudProviders?.[selectedModel.cloud.providerId];
        if (!provider?.apiKey?.trim()) {
          appendMessages([
            {
              id: `e_${Date.now()}`,
              role: 'assistant',
              content:
                `"${selectedModel.name}" runs on a provider, and no API key ` +
                'is set for it yet. Add one in Settings → Cloud models.',
              isError: true,
              createdAt: Date.now(),
            },
          ]);
          return;
        }

        if (!settings.allowCloudModels) {
          appendMessages([
            {
              id: `e_${Date.now()}`,
              role: 'assistant',
              content:
                'Sending this message to a provider would send it off this ' +
                'phone. Turn on "Send prompts to a provider" in Settings → ' +
                'Cloud models to allow it.',
              isError: true,
              createdAt: Date.now(),
            },
          ]);
          return;
        }

        const signal = { aborted: false };
        cloudSignalRef.current = signal;

        const produced = await runCloudTurn({
          providerId: selectedModel.cloud.providerId,
          apiKey: provider.apiKey,
          baseUrl: provider.baseUrl,
          model: selectedModel.cloud.modelId,
          history,
          userInput: text,
          settings,
          signal,
          events: {
            onDelta: piece => {
              if (abortRef.current) return;
              setStreamingText(prev => prev + piece);
            },
          },
        });

        cloudSignalRef.current = null;
        appendMessages(
          abortRef.current
            ? produced.map(m => ({ ...m, content: m.content || '(stopped)' }))
            : produced,
        );
        return;
      }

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
    cloudProviders,
  ]);

  const stop = useCallback(async () => {
    abortRef.current = true;
    // A cloud turn is stopped by its signal; a local one by the
    // engine's own interrupt.
    if (cloudSignalRef.current) cloudSignalRef.current.aborted = true;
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
    // A cloud model has nothing to load — the key check is enough.
    if (model.cloud) return;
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
        cloudIds={cloudIds}
        onSelect={handlePickModel}
        onClose={() => setPickerOpen(false)}
        onBrowse={onOpenModels}
      />
    </SafeAreaView>
  );

  function chatBody() {
    return (
      <View style={styles.column}>
        <ChatHeader
          title={headerTitle}
          titleLabel={`Model: ${selectedModel?.name ?? 'none'}. Change model`}
          showMenu={!wide}
          onMenu={() => setDrawerOpen(true)}
          onPressTitle={() => setPickerOpen(true)}
          onSearch={onOpenModels}
        />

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
          // Android draws a solid grey scroll indicator on the edge of
          // the screen. iOS's fades away after a moment and is barely
          // there to begin with, so the app does not show one at all.
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <ChatIntro
              style={styles.empty}
              onChooseModel={selectedModel ? undefined : () => setPickerOpen(true)}
            />
          }
          ListFooterComponent={
            isBusy && !streamingText ? (
              <ThinkingDots label={liveTool ?? undefined} />
            ) : undefined
          }
        />

        {/*
          The composer has to sit above the keyboard on Android too.

          The app draws edge to edge (`edgeToEdgeEnabled=true`, target
          SDK 36), and in edge-to-edge mode Android no longer resizes the
          window for the keyboard — `adjustResize` is ignored and the IME
          arrives as an inset instead. React Native 0.87 reports that
          inset as `keyboardDidShow`, so the way to stay above the
          keyboard is to pad, not to hope the window shrinks.

          `keyboardVerticalOffset` is the top safe-area inset, and it is
          not a fudge: this view's origin is *below* the status bar (the
          screen's SafeAreaView pads the top), while the keyboard's
          `screenY` is measured from the top of the screen. Subtracting
          the inset puts the two in the same coordinate space. Without it
          the composer sat a status bar's height too low, and on a device
          where the window genuinely does resize — `adjustResize` still
          works below Android 15 — the same arithmetic lands on zero and
          nothing is padded twice.
        */}
        <KeyboardAvoidingView
          behavior="padding"
          keyboardVerticalOffset={insets.top}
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
            cloudProvider={
              selectedModel?.cloud
                ? CLOUD_PROVIDERS.find(
                    p => p.id === selectedModel.cloud?.providerId,
                  )?.name ?? selectedModel.cloud.providerId
                : undefined
            }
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

  statusRow: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  status: { fontSize: 12 },

  listContent: { paddingVertical: spacing.lg, flexGrow: 1 },

  // Atomic Chat centres its greeting in the space above the composer
  // rather than letting it sit at the top of the page.
  empty: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: spacing.xxl,
  },

  emptyButton: {
    marginTop: spacing.lg,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  emptyButtonText: { fontWeight: '700', fontSize: 14 },
});
