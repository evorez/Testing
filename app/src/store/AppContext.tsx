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
  isModelLoaded,
  loadModel,
  stopGeneration,
  unloadModel,
} from '../llama/engine';
import { localPathFor } from '../llama/downloader';
import { loadHistory, saveHistory, clearHistory } from './chat';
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

  messages: ChatMessage[];
  setMessages: (m: ChatMessage[]) => void;
  clearChat: () => Promise<void>;

  engineStatus: EngineStatus;
  selectedModel: ModelEntry | null;
  /** True when the selected model has been downloaded to this device. */
  selectedModelReady: boolean;

  updateSettings: (patch: Partial<PersistedSettings>) => Promise<void>;
  selectModel: (model: ModelEntry | null) => Promise<void>;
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
  const [messages, setMessagesState] = useState<ChatMessage[]>([]);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>({ state: 'idle' });
  const [selectedModel, setSelectedModel] = useState<ModelEntry | null>(null);
  const [selectedModelReady, setSelectedModelReady] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // ── bootstrap ────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const [loaded, history, profile] = await Promise.all([
        loadSettings(),
        loadHistory(),
        getDeviceProfile(),
      ]);
      setSettings(loaded);
      setMessagesState(history);
      setDevice(profile);
      const model = loaded.selectedModelId
        ? findModel(loaded.selectedModelId)
        : null;
      setSelectedModel(model ?? null);
      setReady(true);
    })();
  }, []);

  // ── persistence ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!ready) return;
    saveHistory(messages);
  }, [messages, ready]);

  const updateSettings = useCallback(
    async (patch: Partial<PersistedSettings>) => {
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      await saveSettings(next);
    },
    [],
  );

  const clearChat = useCallback(async () => {
    setMessagesState([]);
    await clearHistory();
  }, []);

  const selectModel = useCallback(
    async (model: ModelEntry | null) => {
      setSelectedModel(model);
      setSelectedModelReady(false);
      await updateSettings({ selectedModelId: model?.id ?? null });
    },
    [updateSettings],
  );

  /**
   * Make sure the model is downloaded and loaded into memory.
   * Returns false (and sets an error status) when it can't be.
   */
  const ensureModelLoaded = useCallback(
    async (model: ModelEntry): Promise<boolean> => {
      const path = localPathFor(model.repo, model.file);
      setEngineStatus({ state: 'loading', name: model.name });
      try {
        const ctx = await loadModel(path, settingsRef.current);
        setSelectedModelReady(true);
        setEngineStatus({
          state: 'ready',
          name: model.name,
          detail:
            ctx?.model?.desc?.split(',')[0]?.trim() ||
            `${(ctx?.model?.size ?? 0) / (1024 * 1024) / 1024 >= 1 ? ((ctx?.model?.size ?? 0) / 1024 ** 3).toFixed(2) + ' GB' : 'loaded'}`,
        });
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
      messages,
      setMessages: setMessagesState,
      clearChat,
      engineStatus,
      selectedModel,
      selectedModelReady,
      updateSettings,
      selectModel,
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
      messages,
      clearChat,
      engineStatus,
      selectedModel,
      selectedModelReady,
      updateSettings,
      selectModel,
      ensureModelLoaded,
      releaseModel,
      interrupt,
      isBusy,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export { isModelLoaded };
