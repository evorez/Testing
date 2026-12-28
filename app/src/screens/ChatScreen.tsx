import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import { Icon } from '../components/Icon';
import { radius, spacing } from '../theme';
import { runCloudTurn, runTurn } from '../agent/runner';
import { modeLabel, nextMode, resolveMode } from '../agent/modes';
import { applyAgent } from '../store/agents';
import { memoryBlock } from '../store/memory';
import {
  rankChunksByEmbedding,
  retrievalBlock,
  searchChunks,
} from '../llama/docIngest';
import { embedQuery } from '../llama/embeddings';
import {
  onSpeakingFinished,
  speakText,
  startDictation,
  stopDictation,
  stopSpeaking,
} from '../llama/voice';
import {
  convoAfterDictation,
  convoAfterSpeaking,
  convoAfterTurnEnd,
  type ConvoPhase,
} from '../llama/conversation';
import {
  draftWithoutCommand,
  insertTemplate,
  matchingCommands,
  type SlashCommand,
} from '../llama/slash';
import {
  launchCamera,
  launchImageLibrary,
  type PhotoQuality,
} from 'react-native-image-picker';
import {
  imageRefusalFor,
  toAttachedImage,
  type AttachedImage,
} from '../llama/images';
import type { ChatMessage } from '../types';
import { CATALOG } from '../llama/catalog';
import * as fs from '../llama/fs';
import { modelLocalPath } from '../llama/downloader';
import { getContext } from '../llama/engine';
import { CLOUD_PROVIDERS } from '../llama/cloud/providers';
import {
  buildCloudEntries,
  useCloudCatalogs,
} from '../llama/cloud/catalog';
import {
  estimateCostUsd,
  estimateTokens,
  evaluateSpendPolicy,
  formatUsd,
} from '../llama/cloud/pricing';
import {
  loadSpend,
  recordSpend,
  summarizeToday,
  type SpendRecord,
} from '../store/cloudSpend';
import {
  DISCLOSURE_SCOPES,
  authorLabelFor,
  buildQuote,
  buildSendPreview,
  findQuoteTargetIndex,
  historyForScope,
  quoteForScope,
  quoteJumpNotice,
  type DisclosureScope,
} from '../agent/quotes';
import { loadDraft, saveDraft } from '../store/drafts';
import { EXPORTS_DIR, exportConversation } from '../store/exportChat';
import { ocrImageText } from '../llama/ocr';
import {
  appendWorkbenchVersion,
  createWorkbenchDoc,
  docForMessage,
  loadWorkbenchDocs,
  restoreWorkbenchVersion,
  saveWorkbenchDocs,
  touchWorkbenchDoc,
  type WorkbenchDoc,
} from '../store/workbench';
import { conversationMapEntries } from '../store/conversations';
import { applyModelOverride } from '../types';
import type { QuoteRef } from '../types';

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
    modelOverrides,
    startTemporaryConversation,
    discardEphemeral,
    projects,
    activeAgent,
    turnMemories,
    activeDocument,
    refreshDocumentEmbeddingsAction,
    templates,
    pendingTemplateText,
    setPendingTemplateText,
    pendingQuote,
    setPendingQuote,
    createProjectAction,
    deleteProjectAction,
    moveConversationToProject,
    startConversation,
    selectConversation,
    deleteConversation,
    appendMessages,
    branchConversation,
    askAgentAbout,
    editMessage,
    spliceReplaceMessage,
    settings,
    updateSettings,
    engineStatus,
    selectedModel,
    selectedModelReady,
    visionReady,
    customModels,
    selectModel,
    ensureModelLoaded,
    interrupt,
    isBusy,
    setIsBusy,
    cloudProviders,
  } = useApp();

  const [input, setInput] = useState('');
  // Meaning-retrieval query vector for the exact draft text it was
  // embedded from (035.3). Retrieval uses it only on an exact
  // match, so the preflight preview and the send always agree.
  const [queryVec, setQueryVec] = useState<{
    text: string;
    vec: number[];
  } | null>(null);
  const embedAttemptRef = useRef<string | null>(null);
  // V2 quoted replies: the quote attached to the draft, a jump target
  // highlight, a missing-source notice, and the cloud preflight.
  const [quote, setQuote] = useState<QuoteRef | null>(null);
  // The user message currently being edited, if any. Sending while
  // set replaces that message (revision kept) instead of a new turn.
  const [editingId, setEditingId] = useState<string | null>(null);
  // Cross-chat quoting: {conversationId, title} while picking a
  // source message from another conversation (V2 section 16).
  const [quoteSource, setQuoteSource] = useState<{
    conversationId: string;
    title: string;
  } | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  // Find-in-this-chat (V2 section 16/24): a bar under the header that
  // jumps between messages containing the query, reusing the same
  // scroll+highlight path as quote jumps.
  // Voice (V2 section 20): dictation listening flag + which
  // message is being read aloud. Both stop on send/switch.
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  // Hands-free conversation loop (036.2): phase + mirrors so async
  // voice callbacks always read the current loop state.
  const [convoPhase, setConvoPhase] = useState<ConvoPhase>('idle');
  const convoPhaseRef = useRef<ConvoPhase>('idle');
  convoPhaseRef.current = convoPhase;
  const convoSpokenForRef = useRef<string | null>(null);
  const convoPrimedRef = useRef(false);
  const convoSessionTextRef = useRef('');
  const conversationEnabledRef = useRef(false);
  conversationEnabledRef.current = settings.conversationMode === true;
  const selectedModelConvoRef = useRef(selectedModel);
  selectedModelConvoRef.current = selectedModel;
  const beginDictationRef = useRef<() => Promise<boolean>>(async () => false);
  const sendRef = useRef<() => void>(() => {});
  // Image attachment (V2 section 20): held in memory only until the
  // next send; the transcript keeps just the file name.
  const [attachedImage, setAttachedImage] = useState<AttachedImage | null>(
    null,
  );
  const [findOpen, setFindOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [wbDocs, setWbDocs] = useState<WorkbenchDoc[]>([]);
  const [wbDocId, setWbDocId] = useState<string | null>(null);
  const [wbText, setWbText] = useState('');
  const [findQuery, setFindQuery] = useState('');
  const [findIndex, setFindIndex] = useState(0);
  const [jumpNotice, setJumpNotice] = useState<string | null>(null);
  const [preflight, setPreflight] = useState<{
    text: string;
    quote: QuoteRef | null;
    /** Image attachment riding on this send, when one is attached. */
    image?: AttachedImage | null;
    /** When set, confirming replaces this assistant message. */
    regenerateId?: string;
  } | null>(null);
  const [preflightScope, setPreflightScope] =
    useState<DisclosureScope>('message-quote');
  // Auto-follow stays on at the bottom; reading older messages turns
  // it off and offers a Latest jump instead of yanking the scroll.
  const [followLatest, setFollowLatest] = useState(true);
  const inputRef = useRef<any>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const {
    catalogs: cloudCatalogs,
    refreshing: cloudRefreshing,
    refresh: refreshCloudCatalogs,
  } = useCloudCatalogs(cloudProviders, settings.allowCloudModels);

  const [spend, setSpend] = useState<SpendRecord[]>([]);
  const spendRef = useRef<SpendRecord[]>([]);
  useEffect(() => {
    let alive = true;
    loadSpend().then(records => {
      if (!alive) return;
      spendRef.current = records;
      setSpend(records);
    });
    return () => {
      alive = false;
    };
  }, []);

  const cloudModels = useMemo(
    () => buildCloudEntries(cloudProviders, cloudCatalogs),
    [cloudProviders, cloudCatalogs],
  );

  const cloudIds = useMemo(
    () => cloudModels.map(m => m.id),
    [cloudModels],
  );

  /**
   * Settings as this turn will actually run: the active agent's
   * personality+instructions join the system prompt and its
   * temperature (when set) overrides the chat setting — for local
   * and cloud turns alike, and visible in the cloud preflight.
   */
  const turnSettings = useMemo(() => {
    const withAgent = applyAgent(settings, activeAgent);
    const withModel = applyModelOverride(
      withAgent,
      selectedModel
        ? modelOverrides[selectedModel.id]
        : undefined,
    );
    if (!settings.memoryEnabled) return withModel;
    const block = memoryBlock(turnMemories);
    if (!block) return withModel;
    return {
      ...withModel,
      systemPrompt: `${withModel.systemPrompt}\n\n${block}`,
    };
  }, [settings, activeAgent, turnMemories, selectedModel, modelOverrides]);

  // Index the active document with the loaded local model once per
  // (document, model) pair. Failures are silent here — retrieval
  // falls back to the labelled keyword search.
  useEffect(() => {
    if (!activeDocument || !selectedModel || selectedModel.cloud) return;
    if (!selectedModelReady) return;
    if (activeDocument.embeddingModelId === selectedModel.id) return;
    const key = `${activeDocument.id}:${selectedModel.id}`;
    if (embedAttemptRef.current === key) return;
    embedAttemptRef.current = key;
    void refreshDocumentEmbeddingsAction(activeDocument.id);
  }, [
    activeDocument,
    selectedModel,
    selectedModelReady,
    refreshDocumentEmbeddingsAction,
  ]);

  // Embed the current draft (debounced) so meaning retrieval can
  // rank against exactly the text that will be sent.
  useEffect(() => {
    if (
      !activeDocument?.embeddings?.length ||
      activeDocument.embeddingModelId !== selectedModel?.id ||
      !input.trim()
    ) {
      return;
    }
    const text = input;
    const timer = setTimeout(() => {
      void embedQuery(getContext(), text).then(vec => {
        if (vec) setQueryVec({ text, vec });
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [
    input,
    activeDocument?.embeddings,
    activeDocument?.embeddingModelId,
    selectedModel?.id,
  ]);

  /**
   * Document retrieval (V2 section 19): when a document is active,
   * the passages matching this question join the system prompt —
   * in the cloud preflight preview too, so nothing is sent that
   * was not shown. Labelled keyword-only in the Knowledge UI.
   */
  const withRetrieval = useCallback(
    (base: typeof turnSettings, query: string) => {
      if (!activeDocument) return base;
      const vec =
        queryVec && queryVec.text === query ? queryVec.vec : null;
      const embeddedHits =
        vec &&
        activeDocument.embeddings?.length &&
        activeDocument.embeddingModelId === selectedModel?.id
          ? rankChunksByEmbedding(
              activeDocument.chunks,
              activeDocument.embeddings,
              vec,
            )
          : [];
      const hits = embeddedHits.length
        ? embeddedHits
        : searchChunks(activeDocument.chunks, query);
      const block = retrievalBlock(activeDocument.name, hits, {
        viaEmbeddings: embeddedHits.length > 0,
      });
      if (!block) return base;
      return {
        ...base,
        systemPrompt: `${base.systemPrompt}\n\n${block}`,
      };
    },
    [activeDocument, queryVec, selectedModel],
  );

  // A passage quoted from the Knowledge library lands in the
  // composer here (Settings and Chat are separate tabs).
  useEffect(() => {
    if (!pendingQuote) return;
    setQuote(pendingQuote);
    setPendingQuote(null);
    inputRef.current?.focus();
  }, [pendingQuote, setPendingQuote]);

  // A template used from Settings likewise lands in the draft
  // only — never sent from here (037.3/037.4 honesty rule).
  useEffect(() => {
    if (pendingTemplateText == null) return;
    const body = pendingTemplateText;
    setPendingTemplateText(null);
    setInput(prev =>
      prev.trim() ? `${prev.trimEnd()}\n\n${body}` : body,
    );
    inputRef.current?.focus();
  }, [pendingTemplateText, setPendingTemplateText]);

  const preflightPreview = useMemo(() => {
    if (!preflight || !selectedModel?.cloud) return null;
    const providerName =
      CLOUD_PROVIDERS.find(p => p.id === selectedModel.cloud?.providerId)
        ?.name ?? selectedModel.cloud.providerId;
    return buildSendPreview({
      providerId: selectedModel.cloud.providerId,
      providerName,
      modelId: selectedModel.cloud.modelId,
      modelName: selectedModel.name,
      systemPrompt: withRetrieval(turnSettings, preflight.text)
        .systemPrompt,
      history: historyForScope(activeMessages, preflightScope),
      userText: preflight.text,
      quote: quoteForScope(preflight.quote, preflightScope),
      image: preflight.image
        ? { name: preflight.image.name, sizeBytes: preflight.image.sizeBytes }
        : undefined,
    });
  }, [
    preflight,
    preflightScope,
    selectedModel,
    turnSettings,
    withRetrieval,
    activeMessages,
  ]);

  const preflightPolicy = useMemo(() => {
    if (!preflight || !preflightPreview || !selectedModel?.cloud) return null;
    const catalogModel = cloudCatalogs[
      selectedModel.cloud.providerId
    ]?.find(m => m.id === selectedModel.cloud?.modelId);
    const today = summarizeToday(spend, Date.now());
    const promptText = preflightPreview.parts.map(p => p.text).join('\n');
    const estimate = estimateCostUsd(
      catalogModel,
      promptText,
      settings.maxTokens,
    );
    const policy = evaluateSpendPolicy({
      model: catalogModel,
      freeModelsOnly: settings.freeModelsOnly,
      spentTodayUsd: today.knownUsd,
      dailyLimitUsd: settings.dailyLimitUsd,
    });
    return { ...policy, catalogModel, today, estimate };
  }, [
    preflight,
    preflightPreview,
    selectedModel,
    cloudCatalogs,
    spend,
    settings.freeModelsOnly,
    settings.dailyLimitUsd,
    settings.maxTokens,
  ]);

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

  /**
   * Quote a message (swipe, long-press, or accessibility action).
   * The composer keeps its draft; the quote sits above it until the
   * message is accepted or removed.
   */
  const handleReply = useCallback((source: ChatMessage, excerpt?: string) => {
    setQuote(buildQuote(source, excerpt));
    setJumpNotice(null);
    inputRef.current?.focus();
  }, []);

  // Per-conversation drafts (V2 section 04): restore this
  // conversation's draft text + quote when it becomes active, and
  // persist changes debounced. The loaded marker stops the save
  // effect from wiping the stored draft during the switch itself.
  const activeIdRef = useRef(activeConversationId);
  activeIdRef.current = activeConversationId;
  const draftLoadedFor = useRef<string | null>(null);

  useEffect(() => {
    const id = activeConversationId;
    let cancelled = false;
    (async () => {
      const draft = await loadDraft(id);
      if (cancelled || activeIdRef.current !== id) return;
      draftLoadedFor.current = id;
      setInput(draft?.text ?? '');
      setQuote(draft?.quote ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [activeConversationId]);

  useEffect(() => {
    if (draftLoadedFor.current !== activeConversationId) return;
    const timer = setTimeout(() => {
      saveDraft(activeConversationId, { text: input, quote }).catch(
        () => {},
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [input, quote, activeConversationId]);

  /**
   * Branch from a message (V2 section 16): clone everything up to
   * it into a new conversation and switch to it. The original is
   * untouched; the branch remembers where it came from.
   */
  const handleBranch = useCallback(
    (message: ChatMessage) => {
      if (!activeConversationId) return;
      const id = branchConversation(activeConversationId, message.id);
      if (id) {
        setJumpNotice(
          'Branched from that message — the original chat is unchanged.',
        );
      }
    },
    [activeConversationId, branchConversation],
  );

  const preEditDraft = useRef<{ text: string; quote: QuoteRef | null } | null>(
    null,
  );

  const handleEdit = useCallback(
    (message: ChatMessage) => {
      if (message.role !== 'user') return;
      // Stash the current draft so cancelling an edit restores it
      // instead of silently discarding what was being typed.
      preEditDraft.current = { text: input, quote };
      setEditingId(message.id);
      setInput(message.content);
      setQuote(message.quote ?? null);
      setJumpNotice(null);
      inputRef.current?.focus();
    },
    [input, quote],
  );

  const handleExportConversation = useCallback(
    async (conversationId: string) => {
      const conv = conversations.find(c => c.id === conversationId);
      if (!conv) return;
      try {
        const path = await exportConversation(conv);
        setJumpNotice(`Export saved on this device: ${path}`);
      } catch (err) {
        setJumpNotice(
          `Export failed: ${(err as Error).message ?? 'could not write the file'}`,
        );
      }
    },
    [conversations],
  );

  const handleQuoteFromConversation = useCallback(
    (conversationId: string) => {
      const conv = conversations.find(c => c.id === conversationId);
      if (!conv) return;
      setDrawerOpen(false);
      setQuoteSource({ conversationId, title: conv.title });
    },
    [conversations],
  );

  const pickCrossChatQuote = useCallback(
    (message: ChatMessage) => {
      if (!quoteSource) return;
      setQuote({
        ...buildQuote(message),
        sourceConversationId: quoteSource.conversationId,
      });
      setQuoteSource(null);
      setJumpNotice(null);
      inputRef.current?.focus();
    },
    [quoteSource],
  );

  const cancelEdit = useCallback(() => {
    setEditingId(null);
    const stash = preEditDraft.current;
    preEditDraft.current = null;
    setInput(stash?.text ?? '');
    setQuote(stash?.quote ?? null);
  }, []);

  /**
   * Back to an earlier reply (V2 section 16): restore that user
   * message's exact quote and sent text into the composer so the
   * person can revise and resend in the same reply context.
   */
  const handleBackToReply = useCallback((message: ChatMessage) => {
    if (!message.quote) return;
    setQuote(message.quote);
    setInput(message.content);
    setJumpNotice(null);
    inputRef.current?.focus();
  }, []);

  /** Scroll a message into view and flash its highlight. */
  const scrollHighlightTo = useCallback((messageId: string, index: number) => {
    setJumpNotice(null);
    setFollowLatest(false);
    setHighlightedId(messageId);
    listRef.current?.scrollToIndex({
      index,
      animated: true,
      viewPosition: 0.35,
    });
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlightedId(null), 2600);
  }, []);

  /** Jump from a sent quote back to its source card and highlight it. */
  const jumpToSource = useCallback(
    (quote: QuoteRef) => {
      const sourceMessageId = quote.sourceMessageId;
      const index = findQuoteTargetIndex(activeMessages, sourceMessageId);
      if (index < 0) {
        setJumpNotice(quoteJumpNotice(quote, activeConversationId));
        return;
      }
      scrollHighlightTo(sourceMessageId, index);
    },
    [activeMessages, activeConversationId, scrollHighlightTo],
  );

  const findMatches = useMemo(() => {
    const q = findQuery.trim().toLowerCase();
    if (!q) return [];
    const out: { id: string; index: number }[] = [];
    activeMessages.forEach((m, index) => {
      if (m.content.toLowerCase().includes(q)) out.push({ id: m.id, index });
    });
    return out;
  }, [activeMessages, findQuery]);

  const goToFindMatch = useCallback(
    (position: number) => {
      if (findMatches.length === 0) return;
      const wrapped =
        ((position % findMatches.length) + findMatches.length) %
        findMatches.length;
      setFindIndex(wrapped);
      const match = findMatches[wrapped];
      scrollHighlightTo(match.id, match.index);
    },
    [findMatches, scrollHighlightTo],
  );

  /**
   * Actually submit a turn. Splitting this from `send` is what lets
   * the cloud preflight preview the exact request — and cancel with
   * zero sends — before anything leaves the phone.
   */
  const doSend = useCallback(
    async (
      text: string,
      activeQuote: QuoteRef | null,
      scope: DisclosureScope = 'message-quote',
      regen?: { assistantId: string },
      image?: AttachedImage | null,
    ) => {
    if (!selectedModel || isBusy) return;

    // Capability guard, again at the wire: a model that cannot read
    // images refuses here rather than silently dropping the
    // attachment or pretending it was seen.
    if (image) {
      const refusal = imageRefusalFor(selectedModel, { visionReady });
      if (refusal) {
        setJumpNotice(refusal);
        return;
      }
    }

    setInput('');
    setStreamingText('');
    setLiveTool(null);
    abortRef.current = false;
    setFollowLatest(true);
    // Accepted submission consumes the one-use quote.
    if (activeQuote) setQuote(null);

    // The quote a cloud scope actually sends: 'new-message' drops
    // it, and the stored message matches what was sent. Local turns
    // ignore scope entirely.
    const effectiveQuote =
      selectedModel.cloud && scope === 'new-message' ? null : activeQuote;

    // Retrieval for this exact question (same helper the cloud
    // preflight preview uses, so preview and send agree).
    const effectiveSettings = withRetrieval(turnSettings, text);

    // Regenerate: the base is everything before the user message
    // that produced the old answer; that question is re-sent as the
    // new turn's input, never duplicated into history.
    let baseMessages = activeMessages;
    if (regen) {
      const assistantIndex = activeMessages.findIndex(
        m => m.id === regen.assistantId,
      );
      let userIndex = -1;
      for (let i = assistantIndex - 1; i >= 0; i--) {
        if (activeMessages[i].role === 'user') {
          userIndex = i;
          break;
        }
      }
      if (assistantIndex < 0 || userIndex < 0) return;
      baseMessages = activeMessages.slice(0, userIndex);
    }

    const userMessage: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
      ...(effectiveQuote ? { quote: effectiveQuote } : {}),
      ...(image ? { imageName: image.name } : {}),
      createdAt: Date.now(),
    };

    const stampModel = (msgs: ChatMessage[]): ChatMessage[] =>
      msgs.map(m =>
        m.role === 'assistant' && !m.modelLabel
          ? { ...m, modelLabel: selectedModel.name }
          : m,
      );

    const history = selectedModel.cloud
      ? historyForScope(baseMessages, scope)
      : baseMessages;
    if (!regen) appendMessages([userMessage]);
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
          quote: effectiveQuote ?? undefined,
          image: image
            ? { name: image.name, dataUrl: image.dataUrl }
            : undefined,
          settings: effectiveSettings,
          signal,
          events: {
            onDelta: piece => {
              if (abortRef.current) return;
              setStreamingText(prev => prev + piece);
            },
          },
        });

        cloudSignalRef.current = null;
        // Estimated-spend ledger (labelled estimate, never a bill).
        {
          const completionText = produced
            .filter(m => m.role === 'assistant')
            .map(m => m.content)
            .join('\n');
          const promptText = [
            ...history.map(m => m.content),
            text,
          ].join('\n');
          const catalogModel = cloudCatalogs[
            selectedModel.cloud.providerId
          ]?.find(m => m.id === selectedModel.cloud?.modelId);
          void recordSpend(spendRef.current, {
            at: Date.now(),
            providerId: selectedModel.cloud.providerId,
            modelId: selectedModel.cloud.modelId,
            promptTokens: estimateTokens(promptText),
            completionTokens: estimateTokens(completionText),
            estimatedUsd: estimateCostUsd(
              catalogModel,
              promptText,
              estimateTokens(completionText),
            ),
          }).then(next => {
            spendRef.current = next;
            setSpend(next);
          });
        }
        // A stopped turn keeps whatever arrived, labelled as stopped
        // rather than presented as a finished answer (V2 section 16).
        const finalProduced = stampModel(
          abortRef.current
            ? produced.map(m =>
                m.role === 'assistant'
                  ? {
                      ...m,
                      content: m.content || '(stopped)',
                      stopped: true,
                    }
                  : m,
              )
            : produced,
        );
        if (regen && activeConversationId) {
          spliceReplaceMessage(
            activeConversationId,
            regen.assistantId,
            finalProduced,
          );
        } else {
          appendMessages(finalProduced);
        }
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
        quote: activeQuote ?? undefined,
        imagePath: image?.path,
        settings: effectiveSettings,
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

      const localFinal = stampModel(
        abortRef.current
          ? (() => {
              const partial = produced.find(
                m => m.role === 'assistant' && m.content.length > 0,
              );
              return partial
                ? [{ ...partial, stopped: true }]
                : [
                    {
                      id: `a_${Date.now()}`,
                      role: 'assistant' as const,
                      content: '(stopped)',
                      stopped: true,
                      createdAt: Date.now(),
                    },
                  ];
            })()
          : produced,
      );
      if (regen && activeConversationId) {
        spliceReplaceMessage(
          activeConversationId,
          regen.assistantId,
          localFinal,
        );
      } else {
        appendMessages(localFinal);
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
    isBusy,
    selectedModel,
    selectedModelReady,
    visionReady,
    activeMessages,
    appendMessages,
    ensureModelLoaded,
    settings,
    turnSettings,
    withRetrieval,
    setIsBusy,
    engineStatus,
    cloudProviders,
    cloudCatalogs,
    activeConversationId,
    spliceReplaceMessage,
  ]);

  /**
   * Regenerate the last assistant answer (V2 section 16): re-run its
   * question through the current model. Cloud sends preview first,
   * like any other send; the old text archives into revisions.
   */
  const handleRegenerate = useCallback(
    (message: ChatMessage) => {
      if (message.role !== 'assistant' || !selectedModel || isBusy) return;
      const index = activeMessages.findIndex(m => m.id === message.id);
      let userIndex = -1;
      for (let i = index - 1; i >= 0; i--) {
        if (activeMessages[i].role === 'user') {
          userIndex = i;
          break;
        }
      }
      if (userIndex < 0) return;
      const origin = activeMessages[userIndex];
      if (selectedModel.cloud) {
        const provider =
          cloudProviders?.[selectedModel.cloud.providerId];
        if (provider?.apiKey?.trim() && settings.allowCloudModels) {
          setPreflightScope(settings.cloudScope ?? 'message-quote');
          setPreflight({
            text: origin.content,
            quote: origin.quote ?? null,
            regenerateId: message.id,
          });
          return;
        }
      }
      void doSend(origin.content, origin.quote ?? null, 'message-quote', {
        assistantId: message.id,
      });
    },
    [activeMessages, selectedModel, isBusy, cloudProviders, settings, doSend],
  );

  /**
   * The press handler behind the composer's Send.
   *
   * A quoted reply to a reachable cloud model previews exactly what
   * will leave the phone first (destination, quote, history and the
   * new text). Cancelling that preview sends nothing and leaves the
   * draft and quote untouched; confirming submits exactly once. Every
   * other send goes straight to doSend, as before.
   */
  const submitDraft = useCallback(
    (rawText: string) => {
    const text = rawText.trim();
    if (!text || !selectedModel || isBusy) return;
    // Dictation/read-aloud never overlap a new turn.
    void stopDictation();
    setListening(false);
    void stopSpeaking();
    setSpeakingId(null);
    setConvoPhase('idle');

    // Editing replaces the existing message in place (revision
    // kept) — it is not a new turn and nothing is sent anywhere.
    if (editingId && activeConversationId) {
      editMessage(activeConversationId, editingId, text);
      preEditDraft.current = null;
      setEditingId(null);
      setInput('');
      setQuote(null);
      return;
    }

    // An attached image rides on a normal send only — editing a
    // past message cannot add one retroactively.
    if (attachedImage && editingId) {
      setJumpNotice(
        'Images cannot be added while editing a message. Cancel the ' +
          'edit, attach the image, and send as a new message.',
      );
      return;
    }
    if (attachedImage) {
      const refusal = imageRefusalFor(selectedModel, { visionReady });
      if (refusal) {
        setJumpNotice(refusal);
        return;
      }
    }

    if (selectedModel.cloud) {
      const provider = cloudProviders?.[selectedModel.cloud.providerId];
      if (provider?.apiKey?.trim() && settings.allowCloudModels) {
        // Every cloud send previews first: destination + exact parts
        // for the chosen disclosure scope. Cancelling sends nothing
        // and keeps the draft, quote and attachment.
        setPreflightScope(settings.cloudScope ?? 'message-quote');
        setPreflight({ text, quote, image: attachedImage });
        return;
      }
    }

    const imageToSend = attachedImage;
    setAttachedImage(null);
    void doSend(text, quote, 'message-quote', undefined, imageToSend);
    },
    [
    isBusy,
    selectedModel,
    visionReady,
    quote,
    cloudProviders,
    settings,
    doSend,
    attachedImage,
    editingId,
    activeConversationId,
    editMessage,
    ],
  );

  const send = useCallback(() => {
    submitDraft(input);
  }, [input, submitDraft]);
  sendRef.current = send;

  const handleToggleDictation = useCallback(async () => {
    if (listening) {
      // Manual stop breaks the conversation loop (no auto-send).
      setConvoPhase('idle');
      await stopDictation();
      setListening(false);
      return false;
    }
    // 036.8: the device recogniser may send audio over the network,
    // so dictation waits behind the same network consent as the
    // agent tools. Local-only means local-only.
    if (!settings.allowNetworkTools) {
      setJumpNotice(
        'Dictation uses your device\'s speech recogniser, which may ' +
          'send audio over the network, so it stays off while network ' +
          'tools are off. Turn on "Allow network tools" in Settings ' +
          '→ Agent to use it, or type instead.',
      );
      return false;
    }
    try {
      setListening(true);
      convoSessionTextRef.current = '';
      await startDictation(settings.voiceLocale ?? 'en-IN', {
        onText: text => {
          convoSessionTextRef.current += ` ${text}`;
          setInput(prev => (prev.trim() ? `${prev} ${text}` : text));
        },
        onError: message => {
          setJumpNotice(message);
          if (convoPhaseRef.current === 'listening') {
            setConvoPhase('idle');
          }
        },
        onEnd: () => {
          setListening(false);
          const decision = convoAfterDictation({
            enabled: conversationEnabledRef.current,
            phase: convoPhaseRef.current,
            hasText: convoSessionTextRef.current.trim().length > 0,
            isCloud: !!selectedModelConvoRef.current?.cloud,
          });
          if (decision === 'send') {
            setConvoPhase('idle');
            // Let the final transcript commit to state first.
            setTimeout(() => sendRef.current(), 400);
          } else if (decision === 'draft') {
            setConvoPhase('idle');
            setJumpNotice(
              'Conversation mode: your answer is in the draft — ' +
                'review it and send (cloud sends preview first).',
            );
          }
        },
      });
      return true;
    } catch (err) {
      setListening(false);
      setJumpNotice((err as Error).message);
      return false;
    }
  }, [listening, settings.voiceLocale, settings.allowNetworkTools]);
  beginDictationRef.current = handleToggleDictation;

  const handleAttachFrom = useCallback(
    async (source: 'camera' | 'library') => {
      if (!selectedModel) {
        setJumpNotice('Choose a model first — then attach an image.');
        return;
      }
      // Refuse before opening the picker: no point capturing a photo
      // the chosen model cannot read.
      const refusal = imageRefusalFor(selectedModel, { visionReady });
      if (refusal) {
        setJumpNotice(refusal);
        return;
      }
      try {
        const options = {
          mediaType: 'photo' as const,
          includeBase64: true,
          quality: 0.8 as PhotoQuality,
        };
        const res =
          source === 'camera'
            ? await launchCamera(options)
            : await launchImageLibrary(options);
        if (res.didCancel) return;
        if (res.errorCode) {
          setJumpNotice(
            res.errorMessage ?? 'The image picker could not be opened.',
          );
          return;
        }
        const asset = res.assets?.[0];
        if (!asset) {
          setJumpNotice('No image was selected.');
          return;
        }
        const built = toAttachedImage({
          fileName: asset.fileName,
          base64: asset.base64,
          sizeBytes: asset.fileSize,
          uri: asset.uri,
        });
        if ('error' in built) {
          setJumpNotice(built.error);
        } else {
          setAttachedImage(built);
          setJumpNotice(null);
        }
      } catch (err) {
        setJumpNotice((err as Error).message);
      }
    },
    [selectedModel, visionReady],
  );

  const handlePressAttachImage = useCallback(() => {
    if (!selectedModel) {
      setJumpNotice('Choose a model first — then attach an image.');
      return;
    }
    const refusal = imageRefusalFor(selectedModel, { visionReady });
    if (refusal) {
      setJumpNotice(refusal);
      return;
    }
    Alert.alert('Attach image', 'Where should the image come from?', [
      {
        text: 'Take photo',
        onPress: () => void handleAttachFrom('camera'),
      },
      {
        text: 'Photo library',
        onPress: () => void handleAttachFrom('library'),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [handleAttachFrom, selectedModel, visionReady]);

  const resetQuoteState = useCallback(() => {
    setEditingId(null);
    setQuote(null);
    setHighlightedId(null);
    setPreflight(null);
    setJumpNotice(null);
    setFollowLatest(true);
    setFindOpen(false);
    setMapOpen(false);
    setWbDocId(null);
    setSpeakingId(null);
    void stopSpeaking();
    void stopDictation();
    setListening(false);
    setAttachedImage(null);
    setConvoPhase('idle');
    setFindQuery('');
    setFindIndex(0);
  }, []);

  /**
   * Ask another agent about one message (V2 section 28 /
   * EV-REQ-044): a side chat holding only that excerpt — the rest
   * of this thread never leaves with it.
   */
  const handleAskAgent = useCallback(
    (message: ChatMessage) => {
      askAgentAbout({
        role: message.role,
        content: message.content,
        author: 'Assistant',
      });
      resetQuoteState();
      setJumpNotice(
        'New side chat with just this message — ask away; the original is unchanged.',
      );
    },
    [askAgentAbout, resetQuoteState],
  );

  // ── answer workbench (V2 section 28 / EV-REQ-044) ──────────────
  useEffect(() => {
    let alive = true;
    loadWorkbenchDocs().then(docs => {
      if (alive) setWbDocs(docs);
    });
    return () => {
      alive = false;
    };
  }, []);

  const persistWbDocs = useCallback((docs: WorkbenchDoc[]) => {
    setWbDocs(docs);
    void saveWorkbenchDocs(docs);
  }, []);

  const handleWorkbench = useCallback(
    (message: ChatMessage) => {
      if (!activeConversationId || message.role !== 'assistant') return;
      const existing = docForMessage(wbDocs, message.id);
      const doc =
        existing ??
        createWorkbenchDoc(
          activeConversationId,
          message,
          Date.now(),
          `wb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        );
      if (!existing) {
        persistWbDocs(touchWorkbenchDoc(wbDocs, doc));
      }
      setWbText(doc.versions[doc.versions.length - 1].text);
      setWbDocId(doc.id);
    },
    [activeConversationId, wbDocs, persistWbDocs],
  );

  const activeWbDoc = wbDocs.find(d => d.id === wbDocId) ?? null;

  const handleSaveWbVersion = useCallback(() => {
    if (!activeWbDoc) return;
    const next = appendWorkbenchVersion(activeWbDoc, wbText, Date.now());
    if (next === activeWbDoc) return;
    persistWbDocs(touchWorkbenchDoc(wbDocs, next));
  }, [activeWbDoc, wbText, wbDocs, persistWbDocs]);

  const handleRestoreWbVersion = useCallback(
    (index: number) => {
      if (!activeWbDoc) return;
      const next = restoreWorkbenchVersion(activeWbDoc, index, Date.now());
      persistWbDocs(touchWorkbenchDoc(wbDocs, next));
      setWbText(next.versions[next.versions.length - 1].text);
    },
    [activeWbDoc, wbDocs, persistWbDocs],
  );

  const handleExportWb = useCallback(async () => {
    if (!activeWbDoc) return;
    try {
      try {
        await fs.mkdir(EXPORTS_DIR);
      } catch {
        // Already there.
      }
      const slug =
        activeWbDoc.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40) || 'draft';
      const path = `${EXPORTS_DIR}/workbench-${slug}.md`;
      await fs.writeFile(path, wbText);
      setJumpNotice(`Workbench draft saved on this device: ${path}`);
    } catch (err) {
      setJumpNotice(
        `Workbench export failed: ${(err as Error).message ?? 'could not write the file'}`,
      );
    }
  }, [activeWbDoc, wbText]);

  /**
   * Extract printed text from the attached image (EV-REQ-036.6):
   * OCR output lands in the draft, labelled, for review — it is
   * never sent automatically and never confused with vision.
   */
  const handleExtractImageText = useCallback(async () => {
    const img = attachedImage;
    if (!img?.path) {
      setJumpNotice(
        'This image has no readable file on the device, so text cannot be extracted from it.',
      );
      return;
    }
    try {
      const text = await ocrImageText(img.path);
      if (!text.trim()) {
        setJumpNotice('No printed text was found in that image.');
        return;
      }
      const block = `[Text read from ${img.name} by on-device OCR]\n${text}`;
      setInput(prev => (prev.trim() ? `${prev}\n\n${block}` : block));
      setJumpNotice(
        'Extracted text added to your draft — review it before sending. OCR reads printed text only; it does not describe the image.',
      );
    } catch (err) {
      setJumpNotice((err as Error).message);
    }
  }, [attachedImage]);

  const handleNewChat = useCallback(() => {
    startConversation();
    resetQuoteState();
    setDrawerOpen(false);
  }, [startConversation, resetQuoteState]);

  // Slash commands act on the draft only, from an explicit chip
  // tap. Nothing here sends typed text silently: /send is itself
  // the explicit instruction.
  const runSlashCommand = useCallback(
    (cmd: SlashCommand) => {
      switch (cmd.kind) {
        case 'clear':
          setInput('');
          setQuote(null);
          break;
        case 'new':
          handleNewChat();
          break;
        case 'think':
          void updateSettings({
            enableThinking: !settings.enableThinking,
          });
          setInput(prev => draftWithoutCommand(prev));
          break;
        case 'send': {
          const text = draftWithoutCommand(input);
          setInput(text);
          if (text) submitDraft(text);
          break;
        }
        case 'template':
          setInput(prev => insertTemplate(prev, cmd.template.body));
          break;
      }
    },
    [
      input,
      settings.enableThinking,
      updateSettings,
      submitDraft,
      handleNewChat,
    ],
  );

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

  const lastRealId = useMemo(
    () =>
      [...data].reverse().find(m => m.id !== '__streaming__')?.id ?? null,
    [data],
  );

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

  useEffect(
    () =>
      onSpeakingFinished(() => {
        setSpeakingId(null);
        const next = convoAfterSpeaking({
          enabled: conversationEnabledRef.current,
          phase: convoPhaseRef.current,
        });
        if (next === 'listening') {
          setConvoPhase('listening');
          void beginDictationRef.current().then(started => {
            if (!started) setConvoPhase('idle');
          });
        }
      }),
    [],
  );

  // The loop's speaking leg: a fresh finished reply is read aloud
  // once. Primed on first sight so opening a chat never speaks an
  // old answer unprompted.
  useEffect(() => {
    if (isBusy) return;
    const last = [...activeMessages]
      .reverse()
      .find(m => m.role === 'assistant');
    if (!convoPrimedRef.current) {
      convoPrimedRef.current = true;
      convoSpokenForRef.current = last?.id ?? null;
      return;
    }
    const decision = convoAfterTurnEnd({
      enabled: settings.conversationMode === true,
      phase: convoPhase,
      spokenForId: convoSpokenForRef.current,
      lastAssistant: last ?? null,
    });
    if (!decision.speakMessageId || !last) return;
    convoSpokenForRef.current = last.id;
    setConvoPhase('speaking');
    void speakText(last.content, {
      rate: settings.ttsRate ?? 1,
      voiceId: settings.ttsVoiceId,
    })
      .then(() => setSpeakingId(last.id))
      .catch((err: Error) => {
        setConvoPhase('idle');
        setJumpNotice(err.message);
      });
  }, [
    isBusy,
    activeMessages,
    convoPhase,
    settings.conversationMode,
    settings.ttsRate,
    settings.ttsVoiceId,
  ]);

  const handleToggleSpeak = useCallback(
    async (message: ChatMessage) => {
      if (speakingId === message.id) {
        // Manual stop breaks the conversation loop too.
        setConvoPhase('idle');
        await stopSpeaking();
        setSpeakingId(null);
        return;
      }
      try {
        await speakText(message.content, {
          rate: settings.ttsRate ?? 1,
          voiceId: settings.ttsVoiceId,
        });
        convoSpokenForRef.current = message.id;
        setSpeakingId(message.id);
      } catch (err) {
        setJumpNotice((err as Error).message);
      }
    },
    [speakingId, settings.ttsRate, settings.ttsVoiceId],
  );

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
        branch: !!c.branchFrom,
        ephemeral: !!c.ephemeral,
        projectId: c.projectId,
      }))}
      activeId={activeConversationId ?? undefined}
      onSelect={id => {
        selectConversation(id);
        // A quote belongs to the conversation it was taken from.
        resetQuoteState();
        setDrawerOpen(false);
      }}
      onClose={() => setDrawerOpen(false)}
      onNewChat={handleNewChat}
      onTemporaryChat={() => {
        startTemporaryConversation();
        resetQuoteState();
        setDrawerOpen(false);
      }}
      onDelete={deleteConversation}
      onQuoteFromConversation={handleQuoteFromConversation}
      onExportConversation={id => void handleExportConversation(id)}
      projects={projects}
      onCreateProject={createProjectAction}
      onDeleteProject={deleteProjectAction}
      onMoveToProject={moveConversationToProject}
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
        favoriteIds={settings.favoriteModelIds}
        onRefresh={() => void refreshCloudCatalogs()}
        refreshing={cloudRefreshing}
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
          onPressTitle={() => {
            setPickerOpen(true);
            // Opening the picker refreshes the provider catalogues
            // (cache renders first; Local Only peeks only).
            void refreshCloudCatalogs();
          }}
          onSearch={onOpenModels}
          onFindInChat={() => {
            setFindOpen(open => !open);
            if (findOpen) {
              setFindQuery('');
              setFindIndex(0);
            }
          }}
          onConversationMap={() => {
            setMapOpen(open => !open);
            setFindOpen(false);
          }}
        />

        {mapOpen ? (
          <View style={[styles.mapPanel, { backgroundColor: theme.canvas, borderBottomColor: theme.border }]}>
            <View style={styles.mapHeader}>
              <Text style={[styles.mapTitle, { color: theme.ink }]}>
                Conversation map
              </Text>
              <Pressable
                onPress={() => setMapOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close conversation map"
                hitSlop={8}
              >
                <Text style={[styles.mapClose, { color: theme.accent }]}>
                  Close
                </Text>
              </Pressable>
            </View>
            {activeMessages.length === 0 ? (
              <Text style={[styles.mapEmpty, { color: theme.inkSoft }]}>
                No messages yet — send one and it will appear here.
              </Text>
            ) : (
              <ScrollView style={styles.mapList} nestedScrollEnabled>
                {conversationMapEntries(activeMessages).map(entry => (
                  <Pressable
                    key={entry.messageId}
                    onPress={() => {
                      setMapOpen(false);
                      scrollHighlightTo(entry.messageId, entry.index);
                      setJumpNotice(
                        'Jumped to that message. Use Latest at the bottom to return to the newest message.',
                      );
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Jump to message: ${entry.label}`}
                    style={styles.mapRow}
                  >
                    <Text style={[styles.mapRole, { color: theme.inkFaint }]}>
                      {entry.author}
                    </Text>
                    <Text
                      style={[styles.mapLabel, { color: theme.ink }]}
                      numberOfLines={2}
                    >
                      {entry.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        ) : null}

        {findOpen ? (
          <View
            style={[styles.findBar, { backgroundColor: theme.canvas }]}
          >
            <TextInput
              value={findQuery}
              onChangeText={text => {
                setFindQuery(text);
                setFindIndex(0);
              }}
              placeholder="Find in this chat"
              placeholderTextColor={theme.inkFaint}
              accessibilityLabel="Find in this chat"
              autoCorrect={false}
              autoCapitalize="none"
              style={[
                styles.findInput,
                { color: theme.ink, borderColor: theme.border },
              ]}
              onSubmitEditing={() => goToFindMatch(findIndex)}
            />
            <Text style={[styles.findCount, { color: theme.inkFaint }]}>
              {findQuery.trim()
                ? findMatches.length === 0
                  ? 'No matches'
                  : `${Math.min(findIndex + 1, findMatches.length)} of ${findMatches.length}`
                : ''}
            </Text>
            <Pressable
              onPress={() => goToFindMatch(findIndex - 1)}
              disabled={findMatches.length === 0}
              accessibilityRole="button"
              accessibilityLabel="Previous match"
              accessibilityState={{ disabled: findMatches.length === 0 }}
              style={styles.findStep}
            >
              <Text
                style={[
                  styles.findStepText,
                  {
                    color:
                      findMatches.length === 0
                        ? theme.inkFaint
                        : theme.accent,
                  },
                ]}
              >
                Prev
              </Text>
            </Pressable>
            <Pressable
              onPress={() => goToFindMatch(findIndex + 1)}
              disabled={findMatches.length === 0}
              accessibilityRole="button"
              accessibilityLabel="Next match"
              accessibilityState={{ disabled: findMatches.length === 0 }}
              style={styles.findStep}
            >
              <Text
                style={[
                  styles.findStepText,
                  {
                    color:
                      findMatches.length === 0
                        ? theme.inkFaint
                        : theme.accent,
                  },
                ]}
              >
                Next
              </Text>
            </Pressable>
          </View>
        ) : null}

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
              highlighted={item.id === highlightedId}
              onReply={
                item.role === 'tool' || item.id === '__streaming__'
                  ? undefined
                  : handleReply
              }
              onJumpToQuote={jumpToSource}
              onBackToReply={
                item.role === 'user' ? handleBackToReply : undefined
              }
              onBranch={
                item.role === 'tool' || item.id === '__streaming__'
                  ? undefined
                  : handleBranch
              }
              onAskAgent={
                item.role === 'tool' || item.id === '__streaming__'
                  ? undefined
                  : handleAskAgent
              }
              onWorkbench={
                item.role === 'assistant' && item.id !== '__streaming__'
                  ? handleWorkbench
                  : undefined
              }
              onEdit={item.role === 'user' ? handleEdit : undefined}
              onRegenerate={
                item.role === 'assistant' &&
                item.id !== '__streaming__' &&
                item.id === lastRealId &&
                !isBusy
                  ? handleRegenerate
                  : undefined
              }
              onToggleSpeak={
                item.role === 'assistant' ? handleToggleSpeak : undefined
              }
              speaking={item.id === speakingId}
            />
          )}
          contentContainerStyle={styles.listContent}
          onScroll={e => {
            const { contentOffset, layoutMeasurement, contentSize } =
              e.nativeEvent;
            const nearBottom =
              contentOffset.y + layoutMeasurement.height >=
              contentSize.height - 96;
            setFollowLatest(nearBottom);
          }}
          scrollEventThrottle={16}
          onContentSizeChange={() => {
            if (followLatest) {
              listRef.current?.scrollToEnd({ animated: true });
            }
          }}
          onScrollToIndexFailed={info => {
            listRef.current?.scrollToOffset({
              offset: info.averageItemLength * info.index,
              animated: true,
            });
          }}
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

        {jumpNotice ? (
          <View style={styles.noticeRow}>
            <Text style={[styles.noticeText, { color: theme.inkSoft }]}>
              {jumpNotice}
            </Text>
          </View>
        ) : null}

        {!followLatest && data.length > 0 ? (
          <View style={styles.latestRow}>
            <Pressable
              onPress={() => {
                setFollowLatest(true);
                listRef.current?.scrollToEnd({ animated: true });
              }}
              accessibilityRole="button"
              accessibilityLabel="Jump to latest message"
              style={[styles.latestChip, { backgroundColor: theme.accentWash }]}
            >
              <Text style={[styles.latestText, { color: theme.accent }]}>
                Latest
              </Text>
            </Pressable>
          </View>
        ) : null}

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
          {activeWbDoc ? (
            <View
              style={[
                styles.wbPanel,
                { backgroundColor: theme.surface, borderTopColor: theme.border },
              ]}
            >
              <View style={styles.mapHeader}>
                <Text style={[styles.mapTitle, { color: theme.ink }]} numberOfLines={1}>
                  {`Workbench — ${activeWbDoc.title}`}
                </Text>
                <Pressable
                  onPress={() => setWbDocId(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Close workbench"
                  hitSlop={8}
                >
                  <Text style={[styles.mapClose, { color: theme.accent }]}>
                    Close
                  </Text>
                </Pressable>
              </View>
              <Text style={[styles.wbCaption, { color: theme.inkSoft }]}>
                Your working copy of this answer. Nothing here runs or
                applies itself — saving keeps versions, and restoring
                an old version adds it as a new one.
              </Text>
              <TextInput
                value={wbText}
                onChangeText={setWbText}
                accessibilityLabel="Workbench text"
                multiline
                autoCorrect={false}
                autoCapitalize="none"
                style={[
                  styles.wbInput,
                  {
                    borderColor: theme.border,
                    color: theme.ink,
                    backgroundColor: theme.canvas,
                  },
                ]}
              />
              <View style={styles.wbActions}>
                <Pressable
                  onPress={handleSaveWbVersion}
                  accessibilityRole="button"
                  accessibilityLabel="Save workbench version"
                  hitSlop={8}
                  style={styles.wbAction}
                >
                  <Text style={[styles.wbActionText, { color: theme.accent }]}>
                    Save version
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleExportWb()}
                  accessibilityRole="button"
                  accessibilityLabel="Export workbench draft"
                  hitSlop={8}
                  style={styles.wbAction}
                >
                  <Text style={[styles.wbActionText, { color: theme.accent }]}>
                    Export
                  </Text>
                </Pressable>
              </View>
              {activeWbDoc.versions.length > 1 ? (
                <ScrollView style={styles.wbHistory} nestedScrollEnabled>
                  {activeWbDoc.versions.map((v, i) => (
                    <View key={`${v.savedAt}-${i}`} style={styles.wbVersionRow}>
                      <Text style={[styles.wbVersionLabel, { color: theme.inkSoft }]}>
                        {`Version ${i + 1} · ${new Date(v.savedAt).toLocaleString()}`}
                      </Text>
                      <Pressable
                        onPress={() => handleRestoreWbVersion(i)}
                        accessibilityRole="button"
                        accessibilityLabel={`Restore version ${i + 1}`}
                        hitSlop={8}
                      >
                        <Text style={[styles.wbActionText, { color: theme.accent }]}>
                          Restore
                        </Text>
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              ) : null}
            </View>
          ) : null}
          {conversations.find(c => c.id === activeConversationId)
            ?.ephemeral ? (
            <View style={styles.tempBanner}>
              <Text style={[styles.tempBannerText, { color: theme.inkSoft }]}>
                Temporary chat — nothing here is saved. It disappears
                when you switch or start another chat.
              </Text>
              <Pressable
                onPress={() => {
                  discardEphemeral();
                  resetQuoteState();
                  setDrawerOpen(false);
                }}
                accessibilityRole="button"
                accessibilityLabel="End temporary chat"
                hitSlop={8}
              >
                <Text style={[styles.tempEndText, { color: theme.danger }]}>
                  End
                </Text>
              </Pressable>
            </View>
          ) : null}
          {(() => {
            const cmds = matchingCommands(input, templates);
            if (!cmds || cmds.length === 0) return null;
            return (
              <View style={styles.slashRow}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.slashScroll}
                >
                  {cmds.map((cmd, i) => (
                    <Pressable
                      key={`${cmd.kind}-${i}`}
                      onPress={() => runSlashCommand(cmd)}
                      accessibilityRole="button"
                      accessibilityLabel={`Use slash command ${cmd.label}`}
                      style={[
                        styles.slashChip,
                        {
                          borderColor: theme.border,
                          backgroundColor: theme.surfaceSunken,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.slashChipText,
                          { color: theme.accent },
                        ]}
                      >
                        {cmd.kind === 'template'
                          ? cmd.template.name
                          : cmd.label}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            );
          })()}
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
            micActive={listening}
            onPressMic={() => void handleToggleDictation()}
            imageName={attachedImage?.name ?? null}
            onExtractImageText={handleExtractImageText}
            onPressAttachImage={handlePressAttachImage}
            onRemoveImage={() => setAttachedImage(null)}
            modeLabel={modeLabel(resolveMode(settings))}
            onPressMode={() =>
              updateSettings({
                chatMode: nextMode(resolveMode(settings)),
              })
            }
            onPressNewChat={handleNewChat}
            quote={quote}
            onRemoveQuote={() => setQuote(null)}
            editing={!!editingId}
            onCancelEdit={cancelEdit}
            onPressQuote={() => quote && jumpToSource(quote)}
            inputRef={inputRef}
          />
        </KeyboardAvoidingView>

        {quoteSource ? (
          <View style={styles.preflightOverlay}>
            <View
              style={[
                styles.preflightSheet,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.preflightTitle, { color: theme.ink }]}>
                Quote from “{quoteSource.title}”
              </Text>
              <Text style={[styles.preflightSub, { color: theme.inkSoft }]}>
                Pick the message to quote. It is copied as a snapshot —
                the other chat does not change.
              </Text>
              <ScrollView style={styles.preflightParts}>
                {(
                  conversations.find(
                    c => c.id === quoteSource.conversationId,
                  )?.messages ?? []
                )
                  .filter(m => m.role !== 'tool' && m.content.trim())
                  .map(m => (
                    <Pressable
                      key={m.id}
                      onPress={() => pickCrossChatQuote(m)}
                      accessibilityRole="button"
                      accessibilityLabel={`Quote ${authorLabelFor(m)}: ${m.content.slice(0, 80)}`}
                      style={[
                        styles.scopeRow,
                        {
                          borderColor: theme.border,
                          backgroundColor: theme.accentWash,
                        },
                      ]}
                    >
                      <View style={styles.scopeText}>
                        <Text
                          style={[styles.scopeLabel, { color: theme.accent }]}
                        >
                          {authorLabelFor(m)}
                        </Text>
                        <Text
                          style={[
                            styles.scopeDetail,
                            { color: theme.inkSoft },
                          ]}
                          numberOfLines={3}
                        >
                          {m.content.replace(/\s+/g, ' ').trim()}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
              </ScrollView>
              <View style={styles.preflightButtons}>
                <Pressable
                  onPress={() => setQuoteSource(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel quoting from another chat"
                  style={styles.preflightCancel}
                >
                  <Text
                    style={[
                      styles.preflightCancelText,
                      { color: theme.inkSoft },
                    ]}
                  >
                    Cancel
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}

        {preflight && preflightPreview ? (
          <View style={styles.preflightOverlay}>
            <View
              style={[
                styles.preflightSheet,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.preflightTitle, { color: theme.ink }]}>
                This will leave your phone
              </Text>
              <Text style={[styles.preflightSub, { color: theme.inkSoft }]}>
                To {preflightPreview.providerName} ·{' '}
                {preflightPreview.modelName} ({preflightPreview.modelId})
              </Text>

              <Text style={[styles.scopeHeading, { color: theme.inkSoft }]}>
                What is included
              </Text>
              {DISCLOSURE_SCOPES.map(scope => {
                const selected = scope.id === preflightScope;
                return (
                  <Pressable
                    key={scope.id}
                    onPress={() => setPreflightScope(scope.id)}
                    accessibilityRole="radio"
                    accessibilityLabel={scope.label}
                    accessibilityState={{ selected, checked: selected }}
                    style={[
                      styles.scopeRow,
                      {
                        borderColor: selected ? theme.ink : theme.border,
                        backgroundColor: selected
                          ? theme.surface
                          : theme.accentWash,
                      },
                    ]}
                  >
                    <View style={styles.scopeText}>
                      <Text style={[styles.scopeLabel, { color: theme.ink }]}>
                        {scope.label}
                      </Text>
                      <Text
                        style={[styles.scopeDetail, { color: theme.inkSoft }]}
                      >
                        {scope.detail}
                      </Text>
                    </View>
                    {selected ? (
                      <Icon name="check" size={16} color={theme.accent} />
                    ) : null}
                  </Pressable>
                );
              })}

              <ScrollView style={styles.preflightParts}>
                {preflightPreview.parts.map((part, i) => (
                  <View key={`${part.kind}-${i}`} style={styles.preflightPart}>
                    <Text
                      style={[
                        styles.preflightPartLabel,
                        { color: theme.accent },
                      ]}
                    >
                      {part.label}
                    </Text>
                    <Text
                      selectable
                      style={[styles.preflightPartText, { color: theme.ink }]}
                    >
                      {part.text}
                    </Text>
                  </View>
                ))}
              </ScrollView>

              <Text style={[styles.preflightNote, { color: theme.inkFaint }]}>
                Nothing has been sent yet. Cancelling sends nothing and
                keeps your draft and quote.
              </Text>

              {preflightPolicy ? (
                <View style={styles.preflightCost}>
                  <Text
                    style={[
                      styles.preflightCostText,
                      { color: theme.inkSoft },
                    ]}
                  >
                    {preflightPolicy.class === 'free'
                      ? 'This model is listed as free.'
                      : preflightPolicy.estimate !== null
                        ? `Estimated cost of this send: up to ${formatUsd(
                            preflightPolicy.estimate,
                          )} (estimate).`
                        : 'Cost unknown — this provider has not published pricing the app can read.'}
                    {preflightPolicy.today.requests > 0
                      ? ` Today’s estimated spend: ${formatUsd(
                          preflightPolicy.today.knownUsd,
                        )}${
                          preflightPolicy.today.unpricedRequests > 0
                            ? ` (+${preflightPolicy.today.unpricedRequests} unpriced)`
                            : ''
                        }.`
                      : ''}
                  </Text>
                  {!preflightPolicy.allowed && preflightPolicy.reason ? (
                    <Text
                      style={[
                        styles.preflightCostText,
                        styles.preflightBlocked,
                        { color: theme.ember },
                      ]}
                    >
                      {preflightPolicy.reason}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.preflightButtons}>
                <Pressable
                  onPress={() => setPreflight(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel sending"
                  style={styles.preflightCancel}
                >
                  <Text
                    style={[
                      styles.preflightCancelText,
                      { color: theme.inkSoft },
                    ]}
                  >
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    const pending = preflight;
                    const scope = preflightScope;
                    setPreflight(null);
                    void updateSettings({ cloudScope: scope });
                    void doSend(
                      pending.text,
                      pending.quote,
                      scope,
                      pending.regenerateId
                        ? { assistantId: pending.regenerateId }
                        : undefined,
                      pending.image ?? undefined,
                    );
                    setAttachedImage(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Send to ${preflightPreview.providerName}`}
                  accessibilityState={{
                    disabled: preflightPolicy
                      ? !preflightPolicy.allowed
                      : false,
                  }}
                  disabled={
                    preflightPolicy ? !preflightPolicy.allowed : false
                  }
                  style={[
                    styles.preflightConfirm,
                    { backgroundColor: theme.accentFill },
                    preflightPolicy && !preflightPolicy.allowed
                      ? styles.preflightConfirmDisabled
                      : null,
                  ]}
                >
                  <Text style={styles.preflightConfirmText}>
                    Send to {preflightPreview.providerName}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  column: { flex: 1 },
  wideRow: { flex: 1, flexDirection: 'row' },
  wideMain: { flex: 1 },

  noticeRow: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  noticeText: { fontSize: 12.5 },

  tempBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  tempBannerText: { flex: 1, fontSize: 12.5 },
  tempEndText: { fontSize: 13, fontWeight: '700' },

  slashRow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  slashScroll: { gap: spacing.sm, paddingRight: spacing.lg },
  slashChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: 'center',
  },
  slashChipText: { fontSize: 13, fontWeight: '600' },

  latestRow: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  latestChip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  latestText: { fontSize: 13.5, fontWeight: '700' },

  preflightOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.42)',
    justifyContent: 'flex-end',
  },
  preflightSheet: {
    maxHeight: '78%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
  },
  preflightTitle: { fontSize: 18, fontWeight: '700' },
  preflightSub: { fontSize: 13.5, marginTop: 2 },
  scopeHeading: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  scopeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
  },
  scopeText: { flex: 1, minWidth: 0 },
  scopeLabel: { fontSize: 14.5, fontWeight: '600' },
  scopeDetail: { fontSize: 12.5, marginTop: 1 },
  preflightParts: { marginTop: spacing.md },
  preflightPart: { marginBottom: spacing.md },
  preflightPartLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  preflightPartText: { fontSize: 14, lineHeight: 20 },
  preflightNote: { fontSize: 12.5, marginTop: spacing.sm },
  preflightCost: { marginTop: spacing.sm },
  preflightCostText: { fontSize: 12.5, lineHeight: 17 },
  preflightBlocked: { marginTop: spacing.xs, fontWeight: '600' },
  preflightConfirmDisabled: { opacity: 0.45 },
  preflightButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  preflightCancel: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
  },
  preflightCancelText: { fontSize: 15, fontWeight: '600' },
  preflightConfirm: {
    flex: 2,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
  },
  preflightConfirmText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },

  wbPanel: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  wbCaption: { fontSize: 12.5, marginBottom: spacing.sm },
  wbInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 14,
    minHeight: 96,
    maxHeight: 180,
    textAlignVertical: 'top',
  },
  wbActions: { flexDirection: 'row', gap: spacing.lg, paddingVertical: spacing.sm },
  wbAction: { minHeight: 48, justifyContent: 'center' },
  wbActionText: { fontSize: 13.5, fontWeight: '700' },
  wbHistory: { maxHeight: 150 },
  wbVersionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    minHeight: 44,
  },
  wbVersionLabel: { fontSize: 12.5 },

  mapPanel: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  mapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  mapTitle: { fontSize: 14, fontWeight: '700' },
  mapClose: { fontSize: 13, fontWeight: '700' },
  mapEmpty: { fontSize: 13, paddingVertical: spacing.sm },
  mapList: { maxHeight: 240 },
  mapRow: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 48,
    alignItems: 'center',
  },
  mapRole: { fontSize: 11.5, fontWeight: '700', width: 72 },
  mapLabel: { flex: 1, fontSize: 13.5 },

  findBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  findInput: {
    flex: 1,
    fontSize: 14,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  findCount: { fontSize: 12, minWidth: 52, textAlign: 'center' },
  findStep: { paddingHorizontal: spacing.xs, paddingVertical: 6 },
  findStepText: { fontSize: 13, fontWeight: '600' },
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
