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
import {
  getDeviceProfile,
  loadModel,
  stopGeneration,
  unloadModel,
} from '../llama/engine';
import { cleanupStagingFiles, modelLocalPath } from '../llama/downloader';
import * as fs from '../llama/fs';
import {
  branchMessages,
  loadConversations,
  orderConversations,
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
  documentAvailableToAgent,
  addDocument as buildAddDocument,
  removeDocument as buildRemoveDocument,
  type StoredDocument,
} from './documents';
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
  addAgent as buildAddAgent,
  duplicateAgent as buildDuplicateAgent,
  removeAgent as buildRemoveAgent,
  restoreBuiltinAgents as buildRestoreBuiltinAgents,
  updateAgent as buildUpdateAgent,
  type AgentPreset,
} from './agents';
import {
  approveAgentImport,
  type AgentImportDraft,
  type AgentPermissionReview,
} from './agentPortable';
import {
  loadSettings,
  saveSettings,
  migrateReturningWelcome,
  DEFAULT_PERSISTED,
  type CloudProviderSettings,
  type PersistedSettings,
} from './settings';
import { cloudModelId, parseCloudModelId } from '../llama/cloud/providers';
import {
  parseBackup,
  serializeBackup,
  type EvorezBackup,
} from './backup';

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
  /** Capture the explicit default, or pass null to create an unbound chat. */
  startConversation: (agentId?: string | null) => string;
  selectConversation: (id: string) => void;
  /** Change only this conversation's binding; messages are not rewritten. */
  assignConversationAgentAction: (
    conversationId: string,
    agentId: string | null,
  ) => boolean;
  conversationNeedsReassignment: boolean;
  toggleConversationPin: (id: string) => void;
  deleteConversation: (id: string) => void;
  appendMessages: (messages: ChatMessage[]) => void;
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
  /** The active chat's agent, or the global default when no chat is open. */
  activeAgent: AgentPreset | null;
  updateAgentAction: (
    id: string,
    patch: Partial<
      Pick<
        AgentPreset,
        | 'name'
        | 'description'
        | 'personality'
        | 'instructions'
        | 'avatar'
        | 'temperature'
        | 'modelId'
        | 'allowNetworkTools'
        | 'voiceLocale'
        | 'voiceId'
        | 'memoryEnabled'
        | 'isolateMemory'
      >
    >,
  ) => void;
  duplicateAgentAction: (id: string) => void;
  importAgentAction: (
    draft: AgentImportDraft,
    review: AgentPermissionReview,
  ) =>
    | { ok: true; agent: AgentPreset }
    | { ok: false; error: string };
  deleteAgentAction: (id: string) => void;
  restoreBuiltinAgentsAction: () => void;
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
  deleteDocumentAction: (id: string) => void;
  /** Passage quoted from the Knowledge library into the composer. */
  pendingQuote: import('../types').QuoteRef | null;
  setPendingQuote: (q: import('../types').QuoteRef | null) => void;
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
  /** Replace validated local data after the UI has asked for confirmation. */
  restoreBackupAction: (backup: EvorezBackup) => Promise<void>;
  selectModel: (
    model: ModelEntry | null,
    options?: { persist?: boolean },
  ) => Promise<void>;
  registerCustomModel: (model: ModelEntry) => Promise<void>;
  removeCustomModel: (id: string) => Promise<void>;
  ensureModelLoaded: (model: ModelEntry) => Promise<boolean>;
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
  const [device, setDevice] = useState<DeviceProfile | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [agents, setAgents] = useState<AgentPreset[]>([]);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [documents, setDocuments] = useState<StoredDocument[]>([]);
  const [pendingQuote, setPendingQuoteState] =
    useState<import('../types').QuoteRef | null>(null);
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
  const deviceRef = useRef(device);
  deviceRef.current = device;

  // ── bootstrap ────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      // An interrupted download leaves a model-sized file in the
      // documents directory. Nothing is downloading when the app starts,
      // so they are cleared out before anything else happens.
      cleanupStagingFiles();

      const [
        loaded,
        stored,
        profile,
        loadedProjects,
        loadedAgents,
        loadedMemories,
        loadedDocuments,
      ] = await Promise.all([
        loadSettings(),
        loadConversations(),
        getDeviceProfile(),
        loadProjects(),
        loadAgents(),
        loadMemories(),
        loadDocuments(),
      ]);

      setSettings(migrateReturningWelcome(loaded, stored.length));
      setDevice(profile);

      const restoredCustom = loaded.customModels ?? [];
      setCustomModels(restoredCustom);

      // Restore ownership and its scoped data together before marking the
      // app ready. A saved agent must not look deleted during bootstrap.
      setConversations(stored);
      setProjects(loadedProjects);
      setAgents(loadedAgents);
      setMemories(loadedMemories);
      setDocuments(loadedDocuments);

      const model =
        ((loaded.pinnedModelId ?? loaded.selectedModelId)
          ? findModel(loaded.pinnedModelId ?? loaded.selectedModelId!) ??
            restoredCustom.find(
              m => m.id === (loaded.pinnedModelId ?? loaded.selectedModelId),
            ) ??
            restoreCloudModel(
              loaded.pinnedModelId ?? loaded.selectedModelId!,
              loaded.cloudProviders,
            )
          : undefined) ?? null;
      setSelectedModel(model);

      // Resume the exact chat the person left, when it still exists.
      // Older saves have no lastConversationId and safely fall back to
      // the newest conversation rather than losing their history.
      const last = loaded.lastConversationId
        ? stored.find(conversation => conversation.id === loaded.lastConversationId)
        : undefined;
      // Pinned-first presentation must not make an older pinned chat the
      // implicit resume target when no last-active id was saved.
      const newest =
        last ?? [...stored].sort((a, b) => b.updatedAt - a.updatedAt)[0];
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
      const previous = settingsRef.current;
      const next = { ...previous, ...patch };
      const nativeSettingsChanged =
        next.contextSize !== previous.contextSize ||
        next.threads !== previous.threads ||
        next.gpuLayers !== previous.gpuLayers;
      settingsRef.current = next;
      setSettings(next);
      if (nativeSettingsChanged) {
        // The next local turn must pass through loadModel's configuration
        // key instead of reusing a context built with the old values.
        setSelectedModelReady(false);
      }
      await saveSettings(next, failedIds => {
        if (!failedIds.length) return;
        const cloudProviders = { ...next.cloudProviders };
        for (const id of failedIds) {
          const provider = cloudProviders[id];
          if (!provider) continue;
          cloudProviders[id] = {
            ...provider,
            apiKey: '',
            apiKeyEncrypted: undefined,
            apiKeyError: true,
          };
        }
        const settled = { ...next, cloudProviders };
        settingsRef.current = settled;
        setSettings(settled);
      });
    },
    [],
  );

  const restoreBackupAction = useCallback(
    async (input: EvorezBackup) => {
      // Revalidate at the state boundary as well as in the file parser. No
      // store is changed until the complete payload has passed validation.
      const backup = parseBackup(serializeBackup(input));
      const current = settingsRef.current;
      const nextSettings: PersistedSettings = {
        ...current,
        ...backup.settings,
        // Provider credential records are never part of a backup. Keeping the
        // current records avoids turning a restore into a logout or key deletion.
        cloudProviders: current.cloudProviders,
        customModels: current.customModels,
        lastConversationId: null,
      };
      const restoredModelId =
        nextSettings.pinnedModelId ?? nextSettings.selectedModelId;
      const restoredModel = restoredModelId
        ? findModel(restoredModelId) ??
          current.customModels.find(model => model.id === restoredModelId) ??
          restoreCloudModel(restoredModelId, current.cloudProviders) ??
          null
        : null;
      nextSettings.selectedModelId = restoredModel?.id ?? null;
      nextSettings.pinnedModelId = restoredModel?.id ?? null;
      nextSettings.activeDocumentId = backup.documents.some(
        document => document.id === nextSettings.activeDocumentId,
      )
        ? nextSettings.activeDocumentId
        : null;
      nextSettings.activeAgentId = backup.agents.some(
        agent => agent.id === nextSettings.activeAgentId,
      )
        ? nextSettings.activeAgentId
        : null;

      const restoredConversations = orderConversations(backup.conversations);
      // Do not leave the old native context alive underneath a restored
      // selection. If the native unload fails, abort before replacing stores.
      await unloadModel();
      await Promise.all([
        saveConversations(restoredConversations),
        saveProjects(backup.projects),
        saveAgents(backup.agents),
        saveMemories(backup.memories),
        saveDocuments(backup.documents),
        updateSettings(nextSettings),
      ]);

      // updateSettings may have applied a secure-storage error callback;
      // retain that settled state rather than overwriting it with the draft.
      setSettings(settingsRef.current);
      setConversations(restoredConversations);
      setProjects(backup.projects);
      setAgents(backup.agents);
      setMemories(backup.memories);
      setDocuments(backup.documents);
      const newest = [...restoredConversations].sort(
        (a, b) => b.updatedAt - a.updatedAt,
      )[0];
      setActiveConversationId(newest?.id ?? null);
      setSelectedModel(restoredModel);
      setSelectedModelReady(false);
      setEngineStatus({ state: 'idle' });
      setPendingQuoteState(null);
    },
    [updateSettings],
  );

  // Persist navigation intent separately from the conversation list. A
  // cold start must restore the chat that was actually on screen, not
  // whichever conversation happened to be updated most recently.
  useEffect(() => {
    if (!ready) return;
    void updateSettings({ lastConversationId: activeConversationId });
  }, [ready, activeConversationId, updateSettings]);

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
        const previous = next[providerId];
        const updated = {
          ...previous,
          ...patch,
          apiKey: patch.apiKey ?? previous?.apiKey ?? '',
        } as CloudProviderSettings;
        if (patch.apiKey !== undefined) {
          if (patch.apiKey.trim()) {
            updated.apiKeyError = false;
          } else {
            // Explicitly clearing a key also clears any unreadable
            // ciphertext; saving an unrelated field must not do that.
            updated.apiKeyEncrypted = undefined;
            updated.apiKeyError = false;
          }
        }
        next[providerId] = updated;
      }

      await updateSettings({ cloudProviders: next });
    },
    [updateSettings],
  );

  // ── conversations ────────────────────────────────────────────────────────
  const startConversation = useCallback((agentId?: string | null) => {
    const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    // Omitting the argument captures the explicit global default. Passing
    // null deliberately creates an unbound chat; neither path rewrites old
    // conversations or treats a legacy record as owned by that default.
    const assignedAgentId =
      agentId === undefined ? settingsRef.current.activeAgentId : agentId;
    const conversation: Conversation = {
      id,
      title: 'New chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      agentId: assignedAgentId ?? null,
      agentAssignmentRequired: false,
    };
    setConversations(prev => orderConversations([conversation, ...prev]));
    setActiveConversationId(id);
    return id;
  }, []);

  const branchConversation = useCallback(
    (fromId: string, messageId: string): string | null => {
      const source = conversations.find(c => c.id === fromId);
      if (!source) return null;
      const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const branched = branchMessages(source, messageId, id, Date.now());
      if (!branched) return null;
      setConversations(prev => orderConversations([branched, ...prev]));
      setActiveConversationId(branched.id);
      return branched.id;
    },
    [conversations],
  );

  const activeConversation = conversations.find(
    conversation => conversation.id === activeConversationId,
  );

  const conversationNeedsReassignment = useMemo(() => {
    if (!activeConversation) return false;
    if (activeConversation.agentAssignmentRequired === true) return true;
    return (
      activeConversation.agentId !== null &&
      activeConversation.agentId !== undefined &&
      !agents.some(agent => agent.id === activeConversation.agentId)
    );
  }, [activeConversation, agents]);

  // A conversation owns its assistant binding. With no open conversation,
  // the global selection is the default used by a new chat instead.
  const activeAgent = useMemo(() => {
    if (activeConversation) {
      if (
        conversationNeedsReassignment ||
        activeConversation.agentId === null ||
        activeConversation.agentId === undefined
      ) {
        return null;
      }
      return (
        agents.find(agent => agent.id === activeConversation.agentId) ?? null
      );
    }
    return agents.find(agent => agent.id === settings.activeAgentId) ?? null;
  }, [activeConversation, agents, conversationNeedsReassignment, settings.activeAgentId]);

  const turnMemories = useMemo(() => {
    const binding = activeConversation
      ? activeConversation.agentId
      : settings.activeAgentId;
    const memoryEnabled = conversationNeedsReassignment
      ? false
      : activeAgent
        ? (activeAgent.memoryEnabled ?? settings.memoryEnabled)
        : binding
          ? false
          : settings.memoryEnabled;
    if (!memoryEnabled) return [];
    return memoriesForTurn(memories, {
      projectId: activeConversation?.projectId,
      agentId: activeAgent?.id,
      agentOnly: activeAgent?.isolateMemory ?? false,
    }).included;
  }, [
    settings.memoryEnabled,
    settings.activeAgentId,
    activeAgent,
    conversationNeedsReassignment,
    memories,
    activeConversation,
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

  const activeDocument = useMemo(() => {
    if (conversationNeedsReassignment) return null;
    const document = documents.find(
      item => item.id === settings.activeDocumentId,
    );
    if (
      !document ||
      !documentAvailableToAgent(document, activeAgent?.id ?? null)
    ) {
      return null;
    }
    return document;
  }, [
    documents,
    settings.activeDocumentId,
    activeAgent,
    conversationNeedsReassignment,
  ]);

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

  const updateAgentAction = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          AgentPreset,
          | 'name'
          | 'description'
          | 'personality'
          | 'instructions'
          | 'avatar'
          | 'temperature'
          | 'modelId'
          | 'allowNetworkTools'
          | 'voiceLocale'
          | 'voiceId'
          | 'memoryEnabled'
          | 'isolateMemory'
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

  const importAgentAction = useCallback(
    (
      draft: AgentImportDraft,
      review: AgentPermissionReview,
    ) => {
      const id = `agent_${Date.now().toString(36)}${Math.floor(
        Math.random() * 1e6,
      ).toString(36)}`;
      const agent = approveAgentImport(draft, review, id);
      if (!agent) {
        return {
          ok: false as const,
          error: 'Review and confirm the imported permissions before enabling it.',
        };
      }
      const next = buildAddAgent(agents, agent);
      if (next === agents) {
        return {
          ok: false as const,
          error: 'The agent could not be added. The agent limit may have been reached.',
        };
      }
      setAgents(next);
      void saveAgents(next);
      return { ok: true as const, agent };
    },
    [agents],
  );

  const deleteAgentAction = useCallback(
    (id: string) => {
      setAgents(prev => {
        const next = buildRemoveAgent(prev, id, { allowBuiltin: true });
        void saveAgents(next);
        return next;
      });
      // Keep every conversation and its messages, but make the deleted
      // ownership explicit so it cannot silently become an unbound chat.
      setConversations(previous =>
        previous.map(conversation =>
          conversation.agentId === id
            ? { ...conversation, agentAssignmentRequired: true }
            : conversation,
        ),
      );
      // Deleting the active agent falls back to no agent.
      if (settingsRef.current.activeAgentId === id) {
        void updateSettings({ activeAgentId: null });
      }
    },
    [updateSettings],
  );

  const restoreBuiltinAgentsAction = useCallback(() => {
    setAgents(prev => {
      const next = buildRestoreBuiltinAgents(prev);
      void saveAgents(next);
      return next;
    });
  }, []);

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

  const selectConversation = useCallback((id: string) => {
    setActiveConversationId(id);
  }, []);

  const assignConversationAgentAction = useCallback(
    (conversationId: string, agentId: string | null): boolean => {
      if (!conversations.some(conversation => conversation.id === conversationId)) {
        return false;
      }
      if (agentId !== null && !agents.some(agent => agent.id === agentId)) {
        return false;
      }
      setConversations(previous =>
        previous.map(conversation =>
          conversation.id === conversationId
            ? {
                ...conversation,
                agentId,
                agentAssignmentRequired: false,
              }
            : conversation,
        ),
      );
      return true;
    },
    [agents, conversations],
  );

  const toggleConversationPin = useCallback((id: string) => {
    setConversations(previous =>
      orderConversations(
        previous.map(conversation =>
          conversation.id === id
            ? { ...conversation, pinned: conversation.pinned !== true }
            : conversation,
        ),
      ),
    );
  }, []);

  const deleteConversation = useCallback((id: string) => {
    setConversations(prev => {
      const next = prev.filter(c => c.id !== id);
      setActiveConversationId(current => {
        if (current !== id) return current;
        // Deleting the open chat must not strand the person on an empty
        // screen while other saved chats remain available.
        return next[0]?.id ?? null;
      });
      return next;
    });
  }, []);

  const appendMessages = useMemo(() => {
    // An async turn can retain this callback from before React commits the
    // conversation created by its first message. Keep that target in the
    // callback closure so its response cannot create a second conversation.
    let targetConversationId = activeConversationId;
    return (messages: ChatMessage[]) => {
      if (!messages.length) return;
      setConversations(prev => {
        const index = prev.findIndex(c => c.id === targetConversationId);
        if (index === -1) {
          // No active conversation yet — create one from the messages.
          const firstUser = messages.find(m => m.role === 'user');
          const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const seen = new Set<string>();
          const uniqueMessages = messages.filter(message => {
            if (seen.has(message.id)) return false;
            seen.add(message.id);
            return true;
          });
          const conversation: Conversation = {
            id,
            title: firstUser ? titleFromMessage(firstUser.content) : 'New chat',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            messages: uniqueMessages,
            agentId: settingsRef.current.activeAgentId ?? null,
            agentAssignmentRequired: false,
          };
          targetConversationId = id;
          setActiveConversationId(id);
          return orderConversations([conversation, ...prev]);
        }

        const next = [...prev];
        const conversation = { ...next[index] };
        const seen = new Set(conversation.messages.map(message => message.id));
        const additions = messages.filter(message => {
          if (seen.has(message.id)) return false;
          seen.add(message.id);
          return true;
        });
        if (!additions.length) return next;
        conversation.messages = [...conversation.messages, ...additions];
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
        return orderConversations([
          moved,
          ...next.filter(c => c.id !== moved.id),
        ]);
      });
    };
  }, [activeConversationId]);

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
    async (
      model: ModelEntry | null,
      options?: { persist?: boolean },
    ) => {
      setSelectedModel(model);
      setSelectedModelReady(false);
      if (options?.persist !== false) {
        await updateSettings({ selectedModelId: model?.id ?? null });
      }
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
      setEngineStatus({ state: 'loading', name: model.name });

      // A cloud model is not a file on this device. Handle it before the
      // local-path existence check: otherwise every valid cloud selection
      // is rejected as "not downloaded" before its provider key is checked.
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

      // The path a model actually has on this device: an imported model
      // was copied in under its own name, not under the repo-and-file
      // name a downloaded one gets.
      const path = modelLocalPath(model);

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
      assignConversationAgentAction,
      conversationNeedsReassignment,
      toggleConversationPin,
      deleteConversation,
      appendMessages,
      branchConversation,
      projects,
      createProjectAction,
      deleteProjectAction,
      moveConversationToProject,
      agents,
      activeAgent,
      updateAgentAction,
      duplicateAgentAction,
      importAgentAction,
      deleteAgentAction,
      restoreBuiltinAgentsAction,
      memories,
      turnMemories,
      addMemoryAction,
      deleteMemoryAction,
      clearMemoriesAction,
      documents,
      activeDocument,
      addDocumentAction,
      deleteDocumentAction,
      pendingQuote,
      setPendingQuote,
      editMessage,
      spliceReplaceMessage,
      renameConversation,
      engineStatus,
      selectedModel,
      selectedModelReady,
      customModels,
      updateSettings,
      restoreBackupAction,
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
      device,
      conversations,
      activeConversationId,
      activeMessages,
      startConversation,
      selectConversation,
      assignConversationAgentAction,
      conversationNeedsReassignment,
      toggleConversationPin,
      deleteConversation,
      appendMessages,
      branchConversation,
      projects,
      createProjectAction,
      deleteProjectAction,
      moveConversationToProject,
      agents,
      activeAgent,
      updateAgentAction,
      duplicateAgentAction,
      importAgentAction,
      deleteAgentAction,
      restoreBuiltinAgentsAction,
      memories,
      turnMemories,
      addMemoryAction,
      deleteMemoryAction,
      clearMemoriesAction,
      documents,
      activeDocument,
      addDocumentAction,
      deleteDocumentAction,
      pendingQuote,
      setPendingQuote,
      editMessage,
      spliceReplaceMessage,
      renameConversation,
      engineStatus,
      selectedModel,
      selectedModelReady,
      customModels,
      updateSettings,
      restoreBackupAction,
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
