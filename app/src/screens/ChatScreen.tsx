import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../store/AppContext';
import { MessageBubble } from '../components/MessageBubble';
import { colors, radius, spacing } from '../theme';
import { runTurn } from '../agent/runner';
import type { ChatMessage } from '../types';
import RNFS from 'react-native-fs';

export function ChatScreen() {
  const {
    messages,
    setMessages,
    settings,
    engineStatus,
    selectedModel,
    selectedModelReady,
    ensureModelLoaded,
    interrupt,
    isBusy,
    setIsBusy,
    clearChat,
  } = useApp();

  const [input, setInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [liveTool, setLiveTool] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const abortRef = useRef(false);

  const canSend = !!selectedModel && !isBusy;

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
    const history = [...messages, userMessage];
    setMessages(history);
    setIsBusy(true);

    try {
      // Make sure a model is actually resident in memory before we start.
      let ctx = null;
      if (selectedModelReady) {
        const { getContext } = require('../llama/engine');
        ctx = getContext();
      } else {
        const ok = await ensureModelLoaded(selectedModel);
        if (!ok) {
          setMessages([
            ...history,
            {
              id: `e_${Date.now()}`,
              role: 'assistant',
              content:
                `Could not load "${selectedModel.name}". ` +
                `${engineStatus.state === 'error' ? engineStatus.message : ''}`,
              isError: true,
              createdAt: Date.now(),
            },
          ]);
          return;
        }
        const { getContext } = require('../llama/engine');
        ctx = getContext();
      }

      if (!ctx) {
        setMessages([
          ...history,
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
          sandboxRoot: RNFS.DocumentDirectoryPath,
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
        setMessages([
          ...history,
          ...(partial
            ? [partial]
            : [
                {
                  id: `a_${Date.now()}`,
                  role: 'assistant' as const,
                  content: '(stopped)',
                  createdAt: Date.now(),
                },
              ]),
        ]);
      } else {
        setMessages([...history, ...produced]);
      }
    } catch (err) {
      setMessages([
        ...messages,
        userMessage,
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
    messages,
    isBusy,
    selectedModel,
    selectedModelReady,
    ensureModelLoaded,
    settings,
    setMessages,
    setIsBusy,
    engineStatus,
  ]);

  const stop = useCallback(async () => {
    abortRef.current = true;
    await interrupt();
  }, [interrupt]);

  const data = useMemo(() => {
    const list = [...messages];
    if (streamingText) {
      list.push({
        id: '__streaming__',
        role: 'assistant',
        content: streamingText,
        createdAt: Date.now(),
      });
    }
    return list;
  }, [messages, streamingText]);

  const statusLine = useMemo(() => {
    if (isBusy) {
      return liveTool ? `running tool: ${liveTool}` : 'thinking…';
    }
    if (engineStatus.state === 'ready') {
      return `${engineStatus.name} · ${engineStatus.detail}`;
    }
    if (engineStatus.state === 'loading') {
      return `loading ${engineStatus.name}…`;
    }
    if (engineStatus.state === 'error') {
      return engineStatus.message;
    }
    return selectedModel
      ? `${selectedModel.name} — not loaded yet`
      : 'No model selected. Open Models to pick one.';
  }, [isBusy, liveTool, engineStatus, selectedModel]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>PhoneAI</Text>
          <Text style={styles.status} numberOfLines={1}>
            {statusLine}
          </Text>
        </View>
        <Pressable
          onPress={clearChat}
          style={styles.headerButton}
          hitSlop={8}
        >
          <Text style={styles.headerButtonText}>Clear</Text>
        </Pressable>
      </View>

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
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Fully offline AI</Text>
            <Text style={styles.emptyBody}>
              Everything runs on this device — no account, no API key, no
              per-token cost. Pick a model in the Models tab, then chat.
            </Text>
          </View>
        }
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <View style={styles.composer}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder={selectedModel ? 'Ask anything…' : 'Load a model first'}
            placeholderTextColor={colors.textFaint}
            multiline
            editable={!!selectedModel}
            onSubmitEditing={send}
          />
          {isBusy ? (
            <Pressable style={styles.sendButton} onPress={stop}>
              <Text style={styles.stopIcon}>■</Text>
            </Pressable>
          ) : (
            <Pressable
              style={[styles.sendButton, !canSend && styles.sendDisabled]}
              onPress={send}
              disabled={!canSend}
            >
              <Text style={styles.sendIcon}>↑</Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  headerText: { flex: 1 },
  title: { color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: 0.3 },
  status: { color: colors.textDim, fontSize: 11, marginTop: 1 },
  headerButton: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  headerButtonText: { color: colors.textDim, fontSize: 13, fontWeight: '600' },

  listContent: { paddingVertical: spacing.lg, flexGrow: 1 },

  empty: { padding: spacing.xl, alignItems: 'center', marginTop: spacing.xxl },
  emptyTitle: {
    color: colors.accent,
    fontSize: 20,
    fontWeight: '800',
    marginBottom: spacing.sm,
  },
  emptyBody: {
    color: colors.textDim,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
    maxWidth: 320,
  },

  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
    backgroundColor: colors.bg,
  },
  input: {
    flex: 1,
    backgroundColor: colors.bgInput,
    borderRadius: radius.lg,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontSize: 15,
    maxHeight: 130,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sendButton: {
    marginLeft: spacing.sm,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { backgroundColor: colors.border },
  sendIcon: { color: '#fff', fontSize: 20, fontWeight: '800' },
  stopIcon: { color: '#fff', fontSize: 15 },
});
