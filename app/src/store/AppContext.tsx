import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ChatMessage, DeviceProfile, ModelEntry } from '../types';
import { findModel } from '../llama/catalog';
import {
  getDeviceProfile,
  loadModel,
  stopGeneration,
  unloadModel,
} from '../llama/engine';
import { modelLocalPath } from '../llama/downloader';
import * as fs from '../llama/fs';
import {
  loadConversations,
  saveConversations,
  titleFromMessage,
  type Conversation,
} from './conversations';
import {
  loadSettings,
  saveSettings,
  DEFAULT_PERSISTED,
  type PersistedSettings,
} from './settings';

export type EngineStatus =
  | { state: 'idle' }
  | { state: 'loading'; name: string }
  | { state: 'ready'; name: string; detail: string }
  | { state: 'error'; message: string };

type AppContextValue = {
  ready: boolean;
  settings: PersistedSettings;
  device: DeviceProfile | null;

  /** All conversations, newest first. */
  conversations: Conversation[];
  activeConversationId: string | null;
  activeMessages: ChatMessage[];
  startConversation: () => string;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  appendMessages: (messages: ChatMessage[]) => void;
  renameConversation: (id: string, title: string) => void;

  engineStatus: EngineStatus;
  selectedModel: ModelEntry | null;
  selectedModelReady: boolean;
  /** Models the user added themselves (imported or discovered). */
  customModels: ModelEntry[];

  updateSettings: (patch: Partial<PersistedSettings>) => Promise<void>;
  selectModel: (model: ModelEntry | null) => Promise<void>;
  registerCustomModel: (model: ModelEntry) => Promise<void>;
  removeCustomModel: (id: string) => Promise<void>;
  ensureModelLoaded: (model: ModelEntry) => Promise<boolean>;
  releaseModel: () => Promise<void>;
  interrupt: () => Promise<void>;
  isBusy: boolean;
  setIsBusy: (b: boolean) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<PersistedSettings>(DEFAULT_PERSISTED);
  const [device, setDevice] = useState<DeviceProfile | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>({ state: 'idle' });
  const [selectedModel, setSelectedModel] = useState<ModelEntry | null>(null);
  const [selectedModelReady, setSelectedModelReady] = useState(false);
  const [customModels, setCustomModels] = useState<ModelEntry[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // ── bootstrap ────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const [loaded, stored, profile] = await Promise.all([
        loadSettings(),
        loadConversations(),
        getDeviceProfile(),
      ]);

      setSettings(loaded);
      setDevice(profile);

      const restoredCustom = loaded.customModels ?? [];
      setCustomModels(restoredCustom);

      setConversations(stored);

      const model =
        (loaded.selectedModelId
          ? findModel(loaded.selectedModelId) ??
            restoredCustom.find(m => m.id === loaded.selectedModelId)
          : undefined) ?? null;
      setSelectedModel(model);

      // Resume the most recent conversation.
      const newest = stored[0];
      setActiveConversationId(newest?.id ?? null);

      setReady(true);
    })();
  }, []);

  // ── persistence ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!ready) return;
    saveConversations(conversations);
  }, [conversations, ready]);

  const updateSettings = useCallback(
    async (patch: Partial<PersistedSettings>) => {
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      await saveSettings(next);
    },
    [],
  );

  // ── conversations ────────────────────────────────────────────────────────
  const startConversation = useCallback(() => {
    const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const conversation: Conversation = {
      id,
      title: 'New chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
    setConversations(prev => [conversation, ...prev]);
    setActiveConversationId(id);
    return id;
  }, []);

  const selectConversation = useCallback((id: string) => {
    setActiveConversationId(id);
  }, []);

  const deleteConversation = useCallback((id: string) => {
    setConversations(prev => prev.filter(c => c.id !== id));
    setActiveConversationId(current => (current === id ? null : current));
  }, []);

  const appendMessages = useCallback(
    (messages: ChatMessage[]) => {
      if (!messages.length) return;
      setConversations(prev => {
        const index = prev.findIndex(c => c.id === activeConversationId);
        if (index === -1) {
          // No active conversation yet — create one from the messages.
          const firstUser = messages.find(m => m.role === 'user');
          const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const conversation: Conversation = {
            id,
            title: firstUser ? titleFromMessage(firstUser.content) : 'New chat',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            messages,
          };
          setActiveConversationId(id);
          return [conversation, ...prev];
        }

        const next = [...prev];
        const conversation = { ...next[index] };
        conversation.messages = [...conversation.messages, ...messages];
        conversation.updatedAt = Date.now();

        // Name the conversation after its first user message.
        if (
          conversation.title === 'New chat' &&
          conversation.messages[0]?.role === 'user'
        ) {
          conversation.title = titleFromMessage(conversation.messages[0].content);
        }

        next[index] = conversation;

        // Keep the active conversation at the top of the list.
        const [moved] = next.splice(index, 1);
        return [moved, ...next.filter(c => c.id !== moved.id)];
      });
    },
    [activeConversationId],
  );

  const renameConversation = useCallback((id: string, title: string) => {
    setConversations(prev =>
      prev.map(c => (c.id === id ? { ...c, title, updatedAt: Date.now() } : c)),
    );
  }, []);

  const activeMessages = useMemo(() => {
    if (!activeConversationId) return [];
    return (
      conversations.find(c => c.id === activeConversationId)?.messages ?? []
    );
  }, [conversations, activeConversationId]);

  // ── models ───────────────────────────────────────────────────────────────
  const selectModel = useCallback(
    async (model: ModelEntry | null) => {
      setSelectedModel(model);
      setSelectedModelReady(false);
      await updateSettings({ selectedModelId: model?.id ?? null });
    },
    [updateSettings],
  );

  const registerCustomModel = useCallback(
    async (model: ModelEntry) => {
      setCustomModels(prev => {
        const next = prev.some(m => m.id === model.id)
          ? prev.map(m => (m.id === model.id ? model : m))
          : [model, ...prev];
        updateSettings({ customModels: next });
        return next;
      });
    },
    [updateSettings],
  );

  const removeCustomModel = useCallback(
    async (id: string) => {
      setCustomModels(prev => {
        const next = prev.filter(m => m.id !== id);
        updateSettings({ customModels: next });
        return next;
      });
    },
    [updateSettings],
  );

  const ensureModelLoaded = useCallback(
    async (model: ModelEntry): Promise<boolean> => {
      // The path a model actually has on this device: an imported model
      // was copied in under its own name, not under the repo-and-file
      // name a downloaded one gets.
      const path = modelLocalPath(model);
      setEngineStatus({ state: 'loading', name: model.name });

      // Never hand a path that is not there to llama.cpp: it does not always
      // fail cleanly, and the chat would sit on "thinking…" with no way out.
      if (!(await fs.exists(path))) {
        setSelectedModelReady(false);
        setEngineStatus({
          state: 'error',
          message:
            `"${model.name}" is not on this device yet. ` +
            'Download it from the Models tab first.',
        });
        return false;
      }

      try {
        const ctx = await loadModel(path, settingsRef.current);
        setSelectedModelReady(true);

        const sizeGb = (ctx?.model?.size ?? 0) / 1024 ** 3;
        const detail =
          ctx?.model?.desc?.split(',')[0]?.trim() ||
          (sizeGb >= 1 ? `${sizeGb.toFixed(2)} GB` : 'loaded');

        setEngineStatus({ state: 'ready', name: model.name, detail });
        return true;
      } catch (err) {
        setSelectedModelReady(false);
        setEngineStatus({ state: 'error', message: (err as Error).message });
        return false;
      }
    },
    [],
  );

  const releaseModel = useCallback(async () => {
    await unloadModel();
    setSelectedModelReady(false);
    setEngineStatus({ state: 'idle' });
  }, []);

  const interrupt = useCallback(async () => {
    await stopGeneration();
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      settings,
      device,
      conversations,
      activeConversationId,
      activeMessages,
      startConversation,
      selectConversation,
      deleteConversation,
      appendMessages,
      renameConversation,
      engineStatus,
      selectedModel,
      selectedModelReady,
      customModels,
      updateSettings,
      selectModel,
      registerCustomModel,
      removeCustomModel,
      ensureModelLoaded,
      releaseModel,
      interrupt,
      isBusy,
      setIsBusy,
    }),
    [
      ready,
      settings,
      device,
      conversations,
      activeConversationId,
      activeMessages,
      startConversation,
      selectConversation,
      deleteConversation,
      appendMessages,
      renameConversation,
      engineStatus,
      selectedModel,
      selectedModelReady,
      customModels,
      updateSettings,
      selectModel,
      registerCustomModel,
      removeCustomModel,
      ensureModelLoaded,
      releaseModel,
      interrupt,
      isBusy,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
