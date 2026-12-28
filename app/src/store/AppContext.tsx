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
import { formatBytes } from '../theme';
import { findModel } from '../llama/catalog';
import { buildDocumentEmbeddings } from '../llama/embeddings';
import {
  getContext,
  getDeviceProfile,
  initVisionForModel,
  loadModel,
  stopGeneration,
  unloadModel,
} from '../llama/engine';
import {
  cleanupStagingFiles,
  localPathFor,
  modelLocalPath,
} from '../llama/downloader';
import * as fs from '../llama/fs';
import {
  askAgentAboutMessages,
  branchMessages,
  loadConversations,
  saveConversations,
  titleFromMessage,
  type Conversation,
} from './conversations';
import {
  createProject as buildProject,
  loadProjects,
  removeProject,
  saveProjects,
  type Project,
} from './projects';
import {
  loadDocuments,
  saveDocuments,
  addDocument as buildAddDocument,
  removeDocument as buildRemoveDocument,
  withDocumentEmbeddings as buildWithEmbeddings,
  type StoredDocument,
} from './documents';
import {
  loadTemplates,
  saveTemplates,
  addTemplate as buildAddTemplate,
  removeTemplate as buildRemoveTemplate,
  toggleTemplateFavorite as buildToggleFavorite,
  importTemplates as buildImportTemplates,
  type PromptTemplate,
} from './templates';
import {
  loadMemories,
  saveMemories,
  addMemory as buildAddMemory,
  removeMemory as buildRemoveMemory,
  memoriesForTurn,
  type MemoryEntry,
  type MemoryScope,
} from './memory';
import {
  loadAgents,
  saveAgents,
  duplicateAgent as buildDuplicateAgent,
  removeAgent as buildRemoveAgent,
  updateAgent as buildUpdateAgent,
  type AgentPreset,
} from './agents';
import {
  loadModelOverrides,
  saveModelOverrides,
  loadSettings,
  saveSettings,
  DEFAULT_PERSISTED,
  type CloudProviderSettings,
  type PersistedSettings,
} from './settings';
import { cloudModelId, parseCloudModelId } from '../llama/cloud/providers';

export type EngineStatus =
  | { state: 'idle' }
  | { state: 'loading'; name: string }
  | { state: 'ready'; name: string; detail: string }
  | { state: 'error'; message: string };

type AppContextValue = {
  ready: boolean;
  settings: PersistedSettings;
  /** Per-model sampling overrides (037.2). */
  modelOverrides: Record<string, import('../types').ModelSamplingOverride>;
  setModelOverride: (
    modelId: string,
    override: import('../types').ModelSamplingOverride,
  ) => void;
  device: DeviceProfile | null;

  /** All conversations, newest first. */
  conversations: Conversation[];
  activeConversationId: string | null;
  activeMessages: ChatMessage[];
  startConversation: () => string;
  /** Start a temporary (unsaved) session (034.6). Returns its id. */
  startTemporaryConversation: () => string;
  /** Discard any temporary session; starts a normal chat if it was active. */
  discardEphemeral: () => void;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  appendMessages: (messages: ChatMessage[]) => void;
  /**
   * Start a side chat holding only one excerpt, for asking another
   * agent (V2 section 28 / EV-REQ-044). Returns the new chat id.
   */
  askAgentAbout: (
    excerpt: { role: string; content: string; author?: string },
  ) => string;
  /**
   * Branch a conversation at a message: clones everything up to and
   * including it into a new conversation and makes it active.
   * Returns the new conversation id, or null when not found.
   */
  branchConversation: (fromId: string, messageId: string) => string | null;
  projects: Project[];
  createProjectAction: (name: string) => boolean;
  deleteProjectAction: (id: string) => void;
  moveConversationToProject: (
    conversationId: string,
    projectId: string | null,
  ) => void;
  agents: AgentPreset[];
  activeAgent: AgentPreset | null;
  updateAgentAction: (
    id: string,
    patch: Partial<
      Pick<
        AgentPreset,
        'name' | 'description' | 'personality' | 'instructions' | 'temperature'
      >
    >,
  ) => void;
  duplicateAgentAction: (id: string) => void;
  deleteAgentAction: (id: string) => void;
  memories: MemoryEntry[];
  /** Memories this turn may include (scope + budget applied). */
  turnMemories: MemoryEntry[];
  addMemoryAction: (
    text: string,
    scope: MemoryScope,
    scopeId?: string,
  ) => { ok: boolean; reason?: string };
  deleteMemoryAction: (id: string) => void;
  clearMemoriesAction: () => void;
  documents: StoredDocument[];
  activeDocument: StoredDocument | null;
  addDocumentAction: (doc: StoredDocument) => { ok: boolean; reason?: string };
  /**
   * (Re)build a document's meaning vectors with the loaded local
   * model (035.3). Resolves false when embedding is unavailable —
   * keyword retrieval remains the fallback, labelled as such.
   */
  refreshDocumentEmbeddingsAction: (id: string) => Promise<boolean>;
  deleteDocumentAction: (id: string) => void;
  /** Passage quoted from the Knowledge library into the composer. */
  pendingQuote: import('../types').QuoteRef | null;
  setPendingQuote: (q: import('../types').QuoteRef | null) => void;
  /** Prompt templates (037.3) and a template sent here from Settings. */
  templates: PromptTemplate[];
  addTemplateAction: (
    name: string,
    body: string,
  ) => { ok: boolean; reason?: string };
  deleteTemplateAction: (id: string) => void;
  toggleTemplateFavoriteAction: (id: string) => void;
  importTemplatesAction: (
    json: string,
  ) => { added: number; error?: string };
  pendingTemplateText: string | null;
  setPendingTemplateText: (t: string | null) => void;
  /**
   * Replace a user message's content, keeping the previous text in
   * its revision history. Returns false when not found.
   */
  editMessage: (
    conversationId: string,
    messageId: string,
    content: string,
  ) => boolean;
  /**
   * Replace one message with zero or more new ones in place
   * (regenerate). An assistant's previous content is archived into
   * the first replacement's revisions. Returns false when missing.
   */
  spliceReplaceMessage: (
    conversationId: string,
    messageId: string,
    replacements: ChatMessage[],
  ) => boolean;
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
  /** True when the loaded vision model's projector is attached (036.7). */
  visionReady: boolean;
  /** The cloud providers that have been set up. */
  cloudProviders: Record<string, CloudProviderSettings>;
  /** Save, change or clear a provider's key, URL and model. */
  setCloudProvider: (
    providerId: string,
    patch: Partial<CloudProviderSettings> | null,
  ) => Promise<void>;
  releaseModel: () => Promise<void>;
  interrupt: () => Promise<void>;
  isBusy: boolean;
  setIsBusy: (b: boolean) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

/**
 * Put a cloud model back together after a restart.
 *
 * The stored id is `cloud:<provider>:<model>`, which is all that is
 * needed to draw the model — but the provider has to still have a key,
 * or the model is a name for something that cannot be reached.
 */
function restoreCloudModel(
  id: string,
  providers: Record<string, CloudProviderSettings>,
): ModelEntry | undefined {
  const parsed = parseCloudModelId(id);
  if (!parsed) return undefined;
  if (!providers[parsed.providerId]?.apiKey?.trim()) return undefined;

  return {
    id: cloudModelId(parsed.providerId, parsed.modelId),
    name: parsed.modelId,
    repo: `${parsed.providerId}/${parsed.modelId}`,
    file: parsed.modelId,
    params: '',
    quant: '',
    family: 'cloud',
    license: 'provider',
    uncensored: false,
    cloud: { providerId: parsed.providerId, modelId: parsed.modelId },
  };
}

/**
 * Say why a model did not load, in words.
 *
 * llama.cpp reports "Failed to load model" for everything: a file that
 * is not a model, a file that is damaged, a file that is too big for
 * the memory the device has. That string on its own is a dead end, so
 * it is turned into something a person can act on.
 */
function describeLoadFailure(err: unknown, model: ModelEntry): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');

  if (/failed to load model/i.test(raw)) {
    return (
      `"${model.name}" could not be loaded. The file may be a LoRA ` +
      'adapter rather than a model, or it may be damaged.'
    );
  }
  if (/out of memory|cannot allocate|bad_alloc/i.test(raw)) {
    return (
      `"${model.name}" needs more memory than this device has. ` +
      'Try a smaller model, or a smaller context size in Settings.'
    );
  }
  if (/no such file|ENOENT/i.test(raw)) {
    return `"${model.name}" is no longer on this device. Import it again.`;
  }
  return `"${model.name}" could not be loaded: ${raw || 'unknown error'}.`;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<PersistedSettings>(DEFAULT_PERSISTED);
  const [modelOverrides, setModelOverrides] = useState<
    Record<string, import('../types').ModelSamplingOverride>
  >({});
  const [device, setDevice] = useState<DeviceProfile | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [agents, setAgents] = useState<AgentPreset[]>([]);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [documents, setDocuments] = useState<StoredDocument[]>([]);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [pendingTemplateText, setPendingTemplateTextState] =
    useState<string | null>(null);
  const [pendingQuote, setPendingQuoteState] =
    useState<import('../types').QuoteRef | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>({ state: 'idle' });
  const [selectedModel, setSelectedModel] = useState<ModelEntry | null>(null);
  const [selectedModelReady, setSelectedModelReady] = useState(false);
  const [visionReady, setVisionReady] = useState(false);
  const [customModels, setCustomModels] = useState<ModelEntry[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const deviceRef = useRef(device);
  deviceRef.current = device;

  // ── bootstrap ────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      // An interrupted download leaves a model-sized file in the
      // documents directory. Nothing is downloading when the app starts,
      // so they are cleared out before anything else happens.
      cleanupStagingFiles();

      const [loaded, stored, profile] = await Promise.all([
        loadSettings(),
        loadConversations(),
        getDeviceProfile(),
      ]);

      setSettings(loaded);
      loadModelOverrides().then(setModelOverrides);
      setDevice(profile);

      const restoredCustom = loaded.customModels ?? [];
      setCustomModels(restoredCustom);

      setConversations(stored);
      loadProjects().then(setProjects);
      loadAgents().then(setAgents);
      loadMemories().then(setMemories);
      loadDocuments().then(setDocuments);
      loadTemplates().then(setTemplates);

      const model =
        (loaded.selectedModelId
          ? findModel(loaded.selectedModelId) ??
            restoredCustom.find(m => m.id === loaded.selectedModelId) ??
            restoreCloudModel(loaded.selectedModelId, loaded.cloudProviders)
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

  const setModelOverride = useCallback(
    (
      modelId: string,
      override: import('../types').ModelSamplingOverride,
    ) => {
      setModelOverrides(prev => {
        const next = { ...prev, [modelId]: override };
        void saveModelOverrides(next);
        return next;
      });
    },
    [],
  );

  const updateSettings = useCallback(
    async (patch: Partial<PersistedSettings>) => {
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      await saveSettings(next);
    },
    [],
  );

  const setCloudProvider = useCallback(
    async (
      providerId: string,
      patch: Partial<CloudProviderSettings> | null,
    ) => {
      const current = settingsRef.current;
      const next = { ...current.cloudProviders };

      if (patch === null) {
        delete next[providerId];
      } else {
        next[providerId] = {
          ...next[providerId],
          ...patch,
        } as CloudProviderSettings;
      }

      await updateSettings({ cloudProviders: next });
    },
    [updateSettings],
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
    // Starting a normal chat ends any temporary session.
    setConversations(prev => [
      conversation,
      ...prev.filter(c => !c.ephemeral),
    ]);
    setActiveConversationId(id);
    return id;
  }, []);

  const startTemporaryConversation = useCallback(() => {
    const id = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const conversation: Conversation = {
      id,
      title: 'Temporary chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      ephemeral: true,
    };
    setConversations(prev => [
      conversation,
      ...prev.filter(c => !c.ephemeral),
    ]);
    setActiveConversationId(id);
    return id;
  }, []);

  const discardEphemeral = useCallback(() => {
    if (!conversations.some(c => c.ephemeral)) return;
    setConversations(prev => prev.filter(c => !c.ephemeral));
    const active = conversations.find(c => c.id === activeConversationId);
    if (active?.ephemeral) {
      startConversation();
    }
  }, [conversations, activeConversationId, startConversation]);

  const branchConversation = useCallback(
    (fromId: string, messageId: string): string | null => {
      const source = conversations.find(c => c.id === fromId);
      if (!source) return null;
      const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const branched = branchMessages(source, messageId, id, Date.now());
      if (!branched) return null;
      setConversations(prev => [
        branched,
        ...prev.filter(c => !c.ephemeral),
      ]);
      setActiveConversationId(branched.id);
      return branched.id;
    },
    [conversations],
  );

  const activeConversationForMemory = conversations.find(
    c => c.id === activeConversationId,
  );

  const turnMemories = useMemo(() => {
    if (!settings.memoryEnabled) return [];
    return memoriesForTurn(memories, {
      projectId: activeConversationForMemory?.projectId,
      agentId: settings.activeAgentId ?? undefined,
    }).included;
  }, [
    settings.memoryEnabled,
    settings.activeAgentId,
    memories,
    activeConversationForMemory,
  ]);

  const addMemoryAction = useCallback(
    (
      text: string,
      scope: MemoryScope,
      scopeId?: string,
    ): { ok: boolean; reason?: string } => {
      // Validity from current state, same pattern as edits:
      // addMemory is pure over the list, so decide against it now.
      const id = `mem_${Date.now().toString(36)}${Math.floor(
        Math.random() * 1e6,
      ).toString(36)}`;
      const { result } = buildAddMemory(
        memories,
        text,
        scope,
        scopeId,
        id,
        Date.now(),
      );
      if (!result.ok) return { ok: false, reason: result.reason };
      setMemories(prev => {
        const next = buildAddMemory(
          prev,
          text,
          scope,
          scopeId,
          id,
          Date.now(),
        ).entries;
        void saveMemories(next);
        return next;
      });
      return { ok: true };
    },
    [memories],
  );

  const deleteMemoryAction = useCallback((id: string) => {
    setMemories(prev => {
      const next = buildRemoveMemory(prev, id);
      void saveMemories(next);
      return next;
    });
  }, []);

  const activeDocument = useMemo(
    () =>
      documents.find(d => d.id === settings.activeDocumentId) ?? null,
    [documents, settings.activeDocumentId],
  );

  const addDocumentAction = useCallback(
    (doc: StoredDocument): { ok: boolean; reason?: string } => {
      const { docs, ok, reason } = buildAddDocument(documents, doc);
      if (!ok) return { ok: false, reason };
      setDocuments(docs);
      void saveDocuments(docs);
      return { ok: true };
    },
    [documents],
  );

  const refreshDocumentEmbeddingsAction = useCallback(
    async (id: string): Promise<boolean> => {
      const ctx = getContext();
      const model = selectedModel;
      if (!ctx || !model || model.cloud) return false;
      const doc = documents.find(d => d.id === id);
      if (!doc) return false;
      const updated = await buildDocumentEmbeddings(ctx, doc, model.id);
      if (!updated) return false;
      if (updated === doc) return true; // already indexed by this model
      const next = buildWithEmbeddings(
        documents,
        id,
        updated.embeddings ?? [],
        updated.embeddingModelId ?? model.id,
      );
      setDocuments(next);
      void saveDocuments(next);
      return true;
    },
    [documents, selectedModel],
  );

  const addTemplateAction = useCallback(
    (name: string, body: string): { ok: boolean; reason?: string } => {
      const res = buildAddTemplate(templates, {
        id: `t_${Date.now()}`,
        name: name.trim(),
        body: body.trimEnd(),
        createdAt: Date.now(),
      });
      if (!res.ok) return { ok: false, reason: res.reason };
      setTemplates(res.templates);
      void saveTemplates(res.templates);
      return { ok: true };
    },
    [templates],
  );

  const deleteTemplateAction = useCallback((id: string) => {
    setTemplates(prev => {
      const next = buildRemoveTemplate(prev, id);
      void saveTemplates(next);
      return next;
    });
  }, []);

  const toggleTemplateFavoriteAction = useCallback((id: string) => {
    setTemplates(prev => {
      const next = buildToggleFavorite(prev, id);
      void saveTemplates(next);
      return next;
    });
  }, []);

  const importTemplatesAction = useCallback(
    (json: string): { added: number; error?: string } => {
      const res = buildImportTemplates(templates, json, Date.now());
      if (res.added > 0) {
        setTemplates(res.templates);
        void saveTemplates(res.templates);
      }
      return { added: res.added, error: res.error };
    },
    [templates],
  );

  const setPendingTemplateText = useCallback((t: string | null) => {
    setPendingTemplateTextState(t);
  }, []);

  const deleteDocumentAction = useCallback(
    (id: string) => {
      setDocuments(prev => {
        const next = buildRemoveDocument(prev, id);
        void saveDocuments(next);
        return next;
      });
      // The document and its chunks go together; if it was the
      // active one, retrieval simply has nothing to include.
      if (settingsRef.current.activeDocumentId === id) {
        void updateSettings({ activeDocumentId: null });
      }
    },
    [updateSettings],
  );

  const setPendingQuote = useCallback(
    (q: import('../types').QuoteRef | null) => setPendingQuoteState(q),
    [],
  );

  const clearMemoriesAction = useCallback(() => {
    setMemories([]);
    void saveMemories([]);
  }, []);

  const activeAgent = useMemo(
    () =>
      agents.find(a => a.id === settings.activeAgentId) ?? null,
    [agents, settings.activeAgentId],
  );

  const updateAgentAction = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          AgentPreset,
          'name' | 'description' | 'personality' | 'instructions' | 'temperature'
        >
      >,
    ) => {
      setAgents(prev => {
        const next = buildUpdateAgent(prev, id, patch);
        void saveAgents(next);
        return next;
      });
    },
    [],
  );

  const duplicateAgentAction = useCallback((id: string) => {
    const newId = `agent_${Date.now().toString(36)}${Math.floor(
      Math.random() * 1e6,
    ).toString(36)}`;
    setAgents(prev => {
      const next = buildDuplicateAgent(prev, id, newId);
      void saveAgents(next);
      return next;
    });
  }, []);

  const deleteAgentAction = useCallback(
    (id: string) => {
      setAgents(prev => {
        const next = buildRemoveAgent(prev, id);
        void saveAgents(next);
        return next;
      });
      // Deleting the active agent falls back to no agent.
      if (settingsRef.current.activeAgentId === id) {
        void updateSettings({ activeAgentId: null });
      }
    },
    [updateSettings],
  );

  const createProjectAction = useCallback(
    (name: string): boolean => {
      const clean = name.replace(/\s+/g, ' ').trim();
      if (!clean) return false;
      // Duplicate names would make the filter chips ambiguous.
      // Validity from current state (same pattern as editMessage).
      if (projects.some(p => p.name.toLowerCase() === clean.toLowerCase())) {
        return false;
      }
      const id = `p_${Date.now().toString(36)}${Math.floor(
        Math.random() * 1e6,
      ).toString(36)}`;
      setProjects(prev => {
        const next = buildProject(prev, clean, id, Date.now());
        void saveProjects(next);
        return next;
      });
      return true;
    },
    [projects],
  );

  const deleteProjectAction = useCallback((id: string) => {
    setProjects(prev => {
      const next = removeProject(prev, id);
      void saveProjects(next);
      return next;
    });
    // Deleting a project un-files its chats; it never deletes them.
    setConversations(prev =>
      prev.map(c =>
        c.projectId === id ? { ...c, projectId: undefined } : c,
      ),
    );
  }, []);

  const moveConversationToProject = useCallback(
    (conversationId: string, projectId: string | null) => {
      setConversations(prev =>
        prev.map(c =>
          c.id === conversationId
            ? { ...c, projectId: projectId ?? undefined }
            : c,
        ),
      );
    },
    [],
  );

  const editMessage = useCallback(
    (conversationId: string, messageId: string, content: string): boolean => {
      // Validity is decided from current state up front (a setState
      // updater runs at render time, so a flag set inside it cannot
      // be read back synchronously); the mutation itself recomputes
      // from `prev` so back-to-back edits keep revisions honest.
      const conv = conversations.find(c => c.id === conversationId);
      const target = conv?.messages.find(m => m.id === messageId);
      if (!target || target.role !== 'user' || target.content === content) {
        return false;
      }
      setConversations(prev =>
        prev.map(c => {
          if (c.id !== conversationId) return c;
          const index = c.messages.findIndex(m => m.id === messageId);
          if (index < 0) return c;
          const current = c.messages[index];
          if (current.role !== 'user') return c;
          const messages = [...c.messages];
          messages[index] = {
            ...current,
            content,
            revisions: [...(current.revisions ?? []), current.content],
          };
          return { ...c, messages, updatedAt: Date.now() };
        }),
      );
      return true;
    },
    [conversations],
  );

  const spliceReplaceMessage = useCallback(
    (
      conversationId: string,
      messageId: string,
      replacements: ChatMessage[],
    ): boolean => {
      const conv = conversations.find(c => c.id === conversationId);
      const index = conv?.messages.findIndex(m => m.id === messageId) ?? -1;
      if (!conv || index < 0) return false;
      setConversations(prev =>
        prev.map(c => {
          if (c.id !== conversationId) return c;
          const i = c.messages.findIndex(m => m.id === messageId);
          if (i < 0) return c;
          const old = c.messages[i];
          const stamped = replacements.map((m, n) =>
            n === 0 && old.role === 'assistant'
              ? {
                  ...m,
                  revisions: [...(old.revisions ?? []), old.content],
                }
              : m,
          );
          const messages = [
            ...c.messages.slice(0, i),
            ...stamped,
            ...c.messages.slice(i + 1),
          ];
          return { ...c, messages, updatedAt: Date.now() };
        }),
      );
      return true;
    },
    [conversations],
  );

  const selectConversation = useCallback(
    (id: string) => {
      setActiveConversationId(id);
      // Leaving a temporary session for a saved chat discards it.
      const target = conversations.find(c => c.id === id);
      if (target && !target.ephemeral) {
        setConversations(prev => prev.filter(c => !c.ephemeral));
      }
    },
    [conversations],
  );

  const deleteConversation = useCallback((id: string) => {
    setConversations(prev => prev.filter(c => c.id !== id));
    setActiveConversationId(current => (current === id ? null : current));
  }, []);

  const askAgentAbout = useCallback(
    (excerpt: { role: string; content: string; author?: string }) => {
      const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const conversation = askAgentAboutMessages(excerpt, id, Date.now());
      setConversations(prev => [
        conversation,
        ...prev.filter(c => !c.ephemeral),
      ]);
      setActiveConversationId(id);
      return id;
    },
    [],
  );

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

      // A cloud model is not on this device, so there is nothing to
      // load — but there is something to check: that the provider has a
      // key. Without one the turn would fail a long way from the cause.
      if (model.cloud) {
        const provider =
          settingsRef.current.cloudProviders[model.cloud.providerId];
        if (!provider?.apiKey?.trim()) {
          setSelectedModelReady(false);
          setEngineStatus({
            state: 'error',
            message:
              `"${model.name}" runs on a provider, and no API key is set ` +
              'for it yet. Add one in Settings → Cloud models.',
          });
          return false;
        }
        setSelectedModelReady(true);
        setEngineStatus({
          state: 'ready',
          name: model.name,
          detail: `via ${provider.baseUrl ?? 'the provider'}`,
        });
        return true;
      }

      // A LoRA adapter is not a model. llama.cpp refuses it with a bare
      // "Failed to load model", which tells the person nothing — so it
      // is recognised here and explained.
      if (model.kind === 'adapter') {
        setSelectedModelReady(false);
        setEngineStatus({
          state: 'error',
          message:
            `"${model.name}" is a LoRA adapter, not a model. It cannot be ` +
            'loaded on its own — it needs a base model to be applied to.',
        });
        return false;
      }

      // A model that cannot fit in the memory this device has will fail
      // inside llama.cpp with an error about the file. It is much kinder
      // to say what the real problem is.
      //
      // The profile is asked for when it is not known yet: somebody who
      // opens the app and taps Load straight away would otherwise skip
      // the check, because the device probe has not finished.
      let profile = deviceRef.current;
      if (!profile) {
        try {
          profile = await getDeviceProfile();
        } catch {
          profile = null;
        }
      }
      const size = model.sizeBytes ?? 0;
      const usable = profile ? profile.usableRamMb * 1024 * 1024 : 0;
      if (profile && size > 0 && usable > 0 && size > usable) {
        setSelectedModelReady(false);
        setEngineStatus({
          state: 'error',
          message:
            `"${model.name}" needs about ${formatBytes(size)} of memory, ` +
            `and this device has ${formatBytes(usable)} free for a model. ` +
            'It will not load — pick a smaller one.',
        });
        return false;
      }

      try {
        const ctx = await loadModel(path, settingsRef.current);
        setSelectedModelReady(true);

        // Vision projector (036.7): attach the mmproj companion when
        // this model has one on disk. Failure just leaves vision
        // unready — attaching images then refuses with the reason.
        setVisionReady(false);
        if (model.vision && model.companionFile) {
          const companionPath = localPathFor(model.repo, model.companionFile);
          if (await fs.exists(companionPath)) {
            const ready = await initVisionForModel(companionPath);
            setVisionReady(ready);
          }
        }

        const sizeGb = (ctx?.model?.size ?? 0) / 1024 ** 3;
        const detail =
          ctx?.model?.desc?.split(',')[0]?.trim() ||
          (sizeGb >= 1 ? `${sizeGb.toFixed(2)} GB` : 'loaded');

        setEngineStatus({ state: 'ready', name: model.name, detail });
        return true;
      } catch (err) {
        setSelectedModelReady(false);
        setEngineStatus({
          state: 'error',
          message: describeLoadFailure(err, model),
        });
        return false;
      }
    },
    [],
  );

  const releaseModel = useCallback(async () => {
    await unloadModel();
    setVisionReady(false);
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
      modelOverrides,
      setModelOverride,
      device,
      conversations,
      activeConversationId,
      activeMessages,
      startConversation,
      startTemporaryConversation,
      discardEphemeral,
      selectConversation,
      deleteConversation,
      appendMessages,
      askAgentAbout,
      branchConversation,
      projects,
      createProjectAction,
      deleteProjectAction,
      moveConversationToProject,
      agents,
      activeAgent,
      updateAgentAction,
      duplicateAgentAction,
      deleteAgentAction,
      memories,
      turnMemories,
      addMemoryAction,
      deleteMemoryAction,
      clearMemoriesAction,
      documents,
      activeDocument,
      addDocumentAction,
      refreshDocumentEmbeddingsAction,
      deleteDocumentAction,
      templates,
      addTemplateAction,
      deleteTemplateAction,
      toggleTemplateFavoriteAction,
      importTemplatesAction,
      pendingTemplateText,
      setPendingTemplateText,
      pendingQuote,
      setPendingQuote,
      editMessage,
      spliceReplaceMessage,
      renameConversation,
      engineStatus,
      selectedModel,
      selectedModelReady,
      visionReady,
      customModels,
      updateSettings,
      selectModel,
      registerCustomModel,
      removeCustomModel,
      ensureModelLoaded,
      cloudProviders: settings.cloudProviders,
      setCloudProvider,
      releaseModel,
      interrupt,
      isBusy,
      setIsBusy,
    }),
    [
      ready,
      settings,
      modelOverrides,
      setModelOverride,
      device,
      conversations,
      activeConversationId,
      activeMessages,
      startConversation,
      startTemporaryConversation,
      discardEphemeral,
      selectConversation,
      deleteConversation,
      appendMessages,
      askAgentAbout,
      branchConversation,
      projects,
      createProjectAction,
      deleteProjectAction,
      moveConversationToProject,
      agents,
      activeAgent,
      updateAgentAction,
      duplicateAgentAction,
      deleteAgentAction,
      memories,
      turnMemories,
      addMemoryAction,
      deleteMemoryAction,
      clearMemoriesAction,
      documents,
      activeDocument,
      addDocumentAction,
      refreshDocumentEmbeddingsAction,
      deleteDocumentAction,
      templates,
      addTemplateAction,
      deleteTemplateAction,
      toggleTemplateFavoriteAction,
      importTemplatesAction,
      pendingTemplateText,
      setPendingTemplateText,
      pendingQuote,
      setPendingQuote,
      editMessage,
      spliceReplaceMessage,
      renameConversation,
      engineStatus,
      selectedModel,
      selectedModelReady,
      visionReady,
      customModels,
      updateSettings,
      selectModel,
      registerCustomModel,
      removeCustomModel,
      ensureModelLoaded,
      setCloudProvider,
      releaseModel,
      interrupt,
      isBusy,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
