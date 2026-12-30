import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { pick, keepLocalCopy } from '@react-native-documents/picker';
import * as fs from '../llama/fs';
import { CATALOG } from '../llama/catalog';
import { listRepoFiles } from '../llama/hf';
import {
  discoveryToEntry,
  knownSize,
  mergeCatalog,
  resolveMissingSizes,
  syncDiscoveries,
  type Discovery,
} from '../llama/discovery';
import {
  downloadModel,
  freeDiskBytes,
  importModelFile,
  deleteLocalModel,
  deletePartialModel,
  isImportedModel,
  modelLocalPath,
  modelsDiskUsage,
  type DownloadHandle,
  type DownloadProgress,
} from '../llama/downloader';
import { fitEstimate } from '../llama/fit';
import {
  evaluateDownloadNetwork,
  formatDownloadEta,
  type DownloadNetworkPolicy,
} from '../llama/downloadPolicy';
import { readNetworkConnection } from '../llama/network';
import {
  loadQueue,
  queueKeyFor,
  recordFromModel,
  saveQueue,
  type QueueRecord,
} from '../store/downloadQueue';
import {
  familyFromArchitecture,
  formatParams,
  readGgufMetadata,
} from '../llama/gguf';
import { sortModels, type ModelSort } from '../llama/sort';
import {
  MODEL_FILTERS,
  filterModelCatalogue,
  isImportedEntry,
  indexModelCatalogue,
  type ModelFilter,
  type ModelHubSection,
} from '../llama/modelFilters';
import { CLOUD_PROVIDERS } from '../llama/cloud/providers';
import {
  buildCloudEntries,
  useCloudCatalogs,
} from '../llama/cloud/catalog';
import { Icon } from '../components/Icon';
import { BrandMark } from '../components/BrandMark';
import { EvorezBadge, evorezColors } from '../components/EvorezUI';
import { SortChips } from '../components/SortChips';
import { EvorezHeader } from '../components/EvorezHeader';
import { ListRow, ListSection } from '../components/ListSection';
import { IOSSlider } from '../components/IOSSlider';
import { IOSSegmented } from '../components/IOSSegmented';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import type { ModelEntry } from '../types';

/**
 * Models — and Discover, merged into one place.
 *
 * There used to be two screens: a curated list of builds, and a
 * Discover tab that showed nothing at all until you typed a search.
 * That second behaviour was the problem. Somebody opening the app wants
 * to see the good models, not to be told what to type.
 *
 * So this screen syncs the Hub's most-liked GGUF repositories the moment
 * it opens, puts them in one list with the curated builds, and sorts
 * that list by the community's favourites. The search box is still here,
 * but it filters a list that is already full — nothing depends on it.
 *
 * The size orders are there because the first question with a local
 * model is "will this fit on my phone", and the answer needs the real
 * byte size, which is read from the Hub rather than guessed.
 *
 * Every card can be downloaded and then loaded without leaving the
 * screen.
 */
function downloadKeyFor(model: Pick<ModelEntry, 'repo' | 'file'>): string {
  return queueKeyFor(model.repo, model.file);
}

export function ModelsScreen({
  onBack,
  onOpenSettings,
  onOpenCloud,
  backLabel = 'Back to Chat',
}: {
  onBack?: () => void;
  onOpenSettings?: () => void;
  onOpenCloud?: () => void;
  backLabel?: string;
}) {
  const theme = useTheme();
  const colors = evorezColors(theme);
  const {
    device,
    selectedModel,
    selectedModelReady,
    selectModel,
    ensureModelLoaded,
    customModels,
    registerCustomModel,
    removeCustomModel,
    cloudProviders,
    settings,
    updateSettings,
  } = useApp();

  const favoriteIds = useMemo(
    () => settings.favoriteModelIds ?? [],
    [settings.favoriteModelIds],
  );
  const toggleFavorite = useCallback(
    (id: string) => {
      const next = favoriteIds.includes(id)
        ? favoriteIds.filter(f => f !== id)
        : [...favoriteIds, id];
      void updateSettings({ favoriteModelIds: next });
    },
    [favoriteIds, updateSettings],
  );

  const [sizes, setSizes] = useState<Record<string, number>>({});
  const [downloaded, setDownloaded] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<Record<string, DownloadProgress>>({});
  const [paused, setPaused] = useState<Record<string, boolean>>({});
  const [diskUsage, setDiskUsage] = useState(0);
  const [freeSpace, setFreeSpace] = useState<number | undefined>();
  const [showUncensored, setShowUncensored] = useState(true);
  const [modelsTab, setModelsTab] = useState<'catalog' | 'installed' | 'remote'>(
    'catalog',
  );
  const [hubSection, setHubSection] = useState<ModelHubSection | null>(null);
  const [modelFilter, setModelFilter] = useState<ModelFilter>('all');
  const [sort, setSort] = useState<ModelSort>('likes');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  /** What the Hub offered us the last time we synced. */
  const [discoveries, setDiscoveries] = useState<Discovery[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  /** The running download for each model, so it can be cancelled. */
  const handles = useRef<Record<string, DownloadHandle | undefined>>({});
  /** Paused handles stay alive so Resume continues the same native job. */
  const pausedRef = useRef<Set<string>>(new Set());
  /** Ignore late native events after Cancel or Delete. */
  const cancelledRef = useRef<Set<string>>(new Set());
  /** Deleted models must not reappear as cancelled queue rows. */
  const removedRef = useRef<Set<string>>(new Set());

  // Persistent download records (V2 section 07): restored on open,
  // with anything cut off mid-download shown as interrupted.
  const [queue, setQueue] = useState<QueueRecord[]>([]);
  const queueRef = useRef<QueueRecord[]>([]);
  const queueLoadedRef = useRef(false);
  const dismissedKeysRef = useRef<Set<string>>(new Set());
  const queueProgressAtRef = useRef<Record<string, number>>({});
  const applyRecord = useCallback((record: QueueRecord) => {
    if (record.state === 'done') dismissedKeysRef.current.add(record.key);
    else dismissedKeysRef.current.delete(record.key);
    queueRef.current = record.state === 'done'
      ? queueRef.current.filter(r => r.key !== record.key)
      : [record, ...queueRef.current.filter(r => r.key !== record.key)];
    setQueue(queueRef.current);
    if (queueLoadedRef.current) void saveQueue(queueRef.current);
  }, []);
  useEffect(() => {
    let alive = true;
    loadQueue().then(records => {
      if (!alive) return;
      // A download or dismissal can happen while storage is loading. Keep
      // that newer action instead of replacing it with the older snapshot.
      const current = queueRef.current;
      const currentKeys = new Set(current.map(record => record.key));
      const recovered = records.filter(
        record =>
          !currentKeys.has(record.key) &&
          !dismissedKeysRef.current.has(record.key),
      );
      queueRef.current = [...current, ...recovered];
      queueLoadedRef.current = true;
      setQueue(queueRef.current);
      void saveQueue(queueRef.current);
    });
    return () => {
      alive = false;
    };
  }, []);
  const dismissRecord = useCallback(
    (key: string) => {
      dismissedKeysRef.current.add(key);
      queueRef.current = queueRef.current.filter(r => r.key !== key);
      setQueue(queueRef.current);
      if (queueLoadedRef.current) void saveQueue(queueRef.current);
    },
    [],
  );
  const makeQueueRecord = useCallback(
    (
      model: ModelEntry,
      state: QueueRecord['state'],
      received?: number,
      total?: number,
    ): QueueRecord => {
      const key = queueKeyFor(model.repo, model.file);
      const existing = queueRef.current.find(record => record.key === key);
      const base = recordFromModel(model, state);
      return {
        ...base,
        received: received ?? existing?.received ?? 0,
        total: total ?? existing?.total ?? base.total,
        validator: existing?.validator,
        updatedAt: Date.now(),
      };
    },
    [],
  );

  /** Bumped on every sync so a stale one cannot overwrite a newer one. */
  const syncToken = useRef(0);
  /** Whether the screen is still mounted, so no state is set after it goes. */
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Changing the slider is not just a persisted preference: apply it to
  // every native job that is still alive, including a paused job.
  useEffect(() => {
    const limit = settings.downloadSpeedLimitBps;
    Object.values(handles.current).forEach(handle => {
      handle?.setMaxBytesPerSecond?.(limit);
    });
  }, [settings.downloadSpeedLimitBps]);

  const refreshLocal = useCallback(async () => {
    const next: Record<string, boolean> = {};
    for (const m of [...customModels, ...CATALOG]) {
      next[m.id] = await fs.exists(modelLocalPath(m));
    }
    // Merged, not replaced: the synced models are checked separately, and
    // a wholesale replacement would wipe their state out.
    setDownloaded(prev => ({ ...prev, ...next }));
    setDiskUsage(await modelsDiskUsage());
    setFreeSpace(await freeDiskBytes());
  }, [customModels]);

  useEffect(() => {
    refreshLocal();
  }, [refreshLocal]);

  // Pull real byte sizes for the curated builds from the HuggingFace API.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const model of CATALOG) {
        try {
          const files = await listRepoFiles(model.repo);
          if (cancelled) return;
          const hit = files.find(f => f.path === model.file);
          if (hit?.size) {
            setSizes(prev => ({ ...prev, [model.id]: hit.size }));
          }
        } catch {
          // Offline or repo missing — the card will show "—" for size.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Sync the Hub.
   *
   * This runs the moment the screen opens, so the list is never empty
   * and the user never has to search for anything. The curated builds
   * stay on screen while it happens, so the screen is useful
   * immediately even offline.
   */
  const sync = useCallback(async () => {
    const token = ++syncToken.current;
    setSyncing(true);
    setSyncError(null);
    try {
      const found = await syncDiscoveries();
      if (!alive.current || token !== syncToken.current) return;
      // A repository whose size was resolved earlier does not have to
      // wait for the file tree again.
      setDiscoveries(
        found.map(d => {
          const known = knownSize(d.repo);
          if (!known || d.sizeBytes) return d;
          return {
            ...d,
            file: d.file ?? known.file,
            sizeBytes: known.sizeBytes,
            sha256: d.sha256 ?? known.sha256,
          };
        }),
      );

      // The listing carries the file names but not always their sizes, so
      // the file tree is asked for what is missing — a few repositories
      // at a time, and the cards update as the answers land. The curated
      // builds are left out: their file is already being resolved.
      const curated = new Set(CATALOG.map(m => m.repo));
      void resolveMissingSizes(
        found.filter(d => !curated.has(d.repo)),
        (repo, file, sizeBytes, sha256) => {
          if (!alive.current || token !== syncToken.current) return;
          setDiscoveries(prev =>
            prev.map(d =>
              d.repo === repo && !d.sizeBytes
                ? { ...d, file: d.file ?? file, sizeBytes, sha256 }
                : d,
            ),
          );
        },
      );
    } catch (err) {
      if (!alive.current || token !== syncToken.current) return;
      setSyncError((err as Error).message);
    } finally {
      if (alive.current && token === syncToken.current) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    sync();
  }, [sync]);

  /**
   * Are the synced models on this device?
   *
   * A model the user downloaded from the Hub has to offer to load itself
   * afterwards, and it has to be findable by the model picker in the
   * chat. The check runs again whenever the sync resolves a file, because
   * the file is half of the path the model is stored under.
   */
  useEffect(() => {
    if (!discoveries.length) return;
    let cancelled = false;
    (async () => {
      const next: Record<string, boolean> = {};
      for (const d of discoveries) {
        if (!d.file) continue;
        const entry = discoveryToEntry(d);
        next[entry.id] = await fs.exists(modelLocalPath(entry));
      }
      if (!cancelled) setDownloaded(prev => ({ ...prev, ...next }));
    })();
    return () => {
      cancelled = true;
    };
  }, [discoveries]);

  /** The whole catalogue: the curated builds plus everything the Hub offered. */
  const catalogue = useMemo(
    () => mergeCatalog(discoveries, sizes),
    [discoveries, sizes],
  );

  /** The curated builds whose file we already know the size of. */
  const sizeOf = useCallback((model: ModelEntry) => model.sizeBytes ?? 0, []);

  /**
   * Cloud and local entries share one index. The chat picker uses the
   * same indexModelCatalogue helper with the same source groups.
   */
  const { catalogs: cloudCatalogs, refresh: refreshCloudCatalogs } =
    useCloudCatalogs(cloudProviders, settings.allowCloudModels);

  const cloudModels = useMemo(
    () => buildCloudEntries(cloudProviders, cloudCatalogs),
    [cloudProviders, cloudCatalogs],
  );
  const hubCatalogue = useMemo(
    () => indexModelCatalogue(cloudModels, customModels, catalogue),
    [cloudModels, customModels, catalogue],
  );
  const downloadedIds = useMemo(
    () => Object.keys(downloaded).filter(id => downloaded[id]),
    [downloaded],
  );

  const sectionModels = useMemo(() => {
    if (hubSection === 'cloud') return cloudModels;
    if (hubSection === 'downloads') return [];
    if (hubSection === 'installed') {
      return hubCatalogue.filter(
        model => downloadedIds.includes(model.id) || isImportedModel(model),
      );
    }
    if (hubSection === 'favorites') {
      return hubCatalogue.filter(model => favoriteIds.includes(model.id));
    }
    if (hubSection === 'imported') {
      return hubCatalogue.filter(isImportedEntry);
    }
    if (hubSection === 'recommended') {
      return hubCatalogue.filter(
        (model, index) =>
          !model.cloud &&
          (model.featuredRank != null ? model.featuredRank <= 5 : index < 3),
      );
    }
    if (hubSection === 'discover') {
      const repos = new Set(discoveries.map(item => item.repo));
      return hubCatalogue.filter(
        model => !model.cloud && (repos.has(model.repo) || !model.localPath),
      );
    }
    return catalogue;
  }, [
    catalogue,
    hubCatalogue,
    cloudModels,
    hubSection,
    favoriteIds,
    discoveries,
    downloadedIds,
  ]);

  const filtered = useMemo(
    () =>
      filterModelCatalogue(sectionModels, {
        query,
        filter: modelFilter,
        downloadedIds,
      }).filter(model => showUncensored || !model.uncensored),
    [sectionModels, query, modelFilter, downloadedIds, showUncensored],
  );

  const sorted = useMemo(
    () => sortModels(filtered, sort, sizeOf),
    [filtered, sort, sizeOf],
  );
  const sectionTitle =
    hubSection === 'discover'
      ? 'Discover on HuggingFace'
      : hubSection === 'recommended'
        ? 'Recommended Models'
        : hubSection === 'installed'
          ? 'Installed Models'
          : hubSection === 'cloud'
            ? 'Cloud Models'
            : hubSection === 'favorites'
              ? 'Favorite Models'
              : hubSection === 'imported'
                ? 'Imported Models'
                : 'Popular Models';

  // Refresh provider catalogues when this section opens (and when a
  // key is saved while it is mounted). Cache renders first either way.
  useEffect(() => {
    void refreshCloudCatalogs();
  }, [refreshCloudCatalogs]);

  /** The models that are already on this device. */
  const onDevice = useMemo(() => {
    const seen = new Set<string>();
    const models: ModelEntry[] = [];
    // A model fetched from the Hub is both remembered *and* in the
    // catalogue, so it is listed once.
    for (const model of [
      ...customModels,
      ...hubCatalogue.filter(
        m => downloaded[m.id] || isImportedModel(m),
      ),
    ]) {
      if (seen.has(model.id)) continue;
      seen.add(model.id);
      models.push(model);
    }
    return models;
  }, [customModels, hubCatalogue, downloaded]);

  /** Favourited models from the whole catalogue (V2 section 06). */
  const favorites = useMemo(
    () => hubCatalogue.filter(m => favoriteIds.includes(m.id)),
    [hubCatalogue, favoriteIds],
  );

  const handleDownload = useCallback(
    async (model: ModelEntry) => {
      const key = downloadKeyFor(model);
      const runningHandle = handles.current[key];
      if (
        runningHandle &&
        pausedRef.current.has(key) &&
        !cancelledRef.current.has(key) &&
        !removedRef.current.has(key)
      ) {
        // Wait for the native begin event before marking the queue active.
        // That event is the acknowledgement that Resume really happened.
        runningHandle.resume();
        return;
      }
      // Only a genuinely new attempt clears cancellation/delete guards.
      // Clearing them while an old handle is still alive would let its late
      // events update a cancelled or deleted model.
      cancelledRef.current.delete(key);
      removedRef.current.delete(key);
      pausedRef.current.delete(key);
      setPaused(prev => ({ ...prev, [key]: false }));
      // An imported model has no repo to fetch: the file is already on
      // this device. Offering to download it would ask the Hub for a repo
      // called "local/…", which does not exist.
      if (isImportedModel(model)) {
        Alert.alert(
          'Already on this device',
          `"${model.name}" was imported from this device, so there is ` +
            'nothing to download. Use Load to use it.',
        );
        return;
      }

      if (!model.file) {
        Alert.alert(
          'Still syncing',
          'The Hub has not told us which file to fetch yet. Try again in ' +
            'a moment.',
        );
        return;
      }

      const networkDecision = evaluateDownloadNetwork(
        settings.downloadNetworkPolicy,
        await readNetworkConnection(),
      );
      if (!networkDecision.allowed) {
        Alert.alert('Wi-Fi required', networkDecision.reason);
        return;
      }
      if (networkDecision.requiresConfirmation) {
        const confirmed = await new Promise<boolean>(resolve => {
          Alert.alert(
            'Use mobile data?',
            `${networkDecision.reason} The model may be several GB.`,
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Download', onPress: () => resolve(true) },
            ],
            { cancelable: true, onDismiss: () => resolve(false) },
          );
        });
        if (!confirmed) return;
      }

      const size = model.sizeBytes;
      if (freeSpace && size && freeSpace < size * 1.2) {
        Alert.alert(
          'Not enough storage',
          `This model needs about ${formatBytes(size)} but only ` +
            `${formatBytes(freeSpace)} is free.`,
        );
        return;
      }

      if (runningHandle) {
        Alert.alert(
          'Already downloading',
          `"${model.name}" is already downloading. Wait for it to finish, ` +
            'or cancel it first.',
        );
        return;
      }

      const existing = queueRef.current.find(record => record.key === key);
      let lastReceived = existing?.received ?? 0;
      let lastTotal = size ?? existing?.total ?? 0;
      let ownHandle: DownloadHandle | undefined;
      const clearOwnHandle = () => {
        if (ownHandle && handles.current[key] === ownHandle) {
          handles.current[key] = undefined;
        }
      };
      const throwIfCancelled = () => {
        if (cancelledRef.current.has(key) || removedRef.current.has(key)) {
          throw new Error('Download cancelled');
        }
      };

      try {
        setProgress(prev => ({
          ...prev,
          [key]: {
            received: lastReceived,
            total: lastTotal,
            fraction: lastTotal > 0 ? lastReceived / lastTotal : 0,
            speed: 0,
          },
        }));
        applyRecord(makeQueueRecord(model, 'active', lastReceived, lastTotal));

        const handle = downloadModel(
          model.repo,
          model.file,
          p => {
            if (cancelledRef.current.has(key) || removedRef.current.has(key)) return;
            lastReceived = p.received;
            lastTotal = p.total || lastTotal;
            setProgress(prev => ({ ...prev, [key]: p }));
            const now = Date.now();
            if (now - (queueProgressAtRef.current[key] ?? 0) >= 1000) {
              queueProgressAtRef.current[key] = now;
              applyRecord(
                makeQueueRecord(model, 'active', lastReceived, lastTotal),
              );
            }
          },
          {
            expectedSha256: model.sha256,
            expectedSizeBytes: size,
            validator: existing?.validator,
            onValidator: validator => {
              if (cancelledRef.current.has(key) || removedRef.current.has(key)) {
                return;
              }
              applyRecord({
                ...makeQueueRecord(model, 'active', lastReceived, lastTotal),
                validator,
              });
            },
            maxBytesPerSecond: settings.downloadSpeedLimitBps,
            onState: state => {
              if (cancelledRef.current.has(key) || removedRef.current.has(key)) return;
              const isPaused = state === 'paused';
              if (isPaused) pausedRef.current.add(key);
              else pausedRef.current.delete(key);
              setPaused(prev => ({ ...prev, [key]: isPaused }));
              if (isPaused) {
                setProgress(prev =>
                  prev[key]
                    ? { ...prev, [key]: { ...prev[key], speed: 0 } }
                    : prev,
                );
              }
              applyRecord(
                makeQueueRecord(
                  model,
                  isPaused ? 'paused' : 'active',
                  lastReceived,
                  lastTotal,
                ),
              );
            },
          },
        );
        ownHandle = handle;
        handles.current[key] = handle;
        const savedTo = await handle.promise;
        clearOwnHandle();
        throwIfCancelled();

        // Look at what actually arrived. A repository can ship a LoRA
        // adapter under a name that looks like a model, and an adapter
        // cannot be loaded — so the card says so instead of offering a
        // Load button that can only fail.
        let kind = model.kind;
        const meta = await readGgufMetadata(savedTo);
        throwIfCancelled();
        if (meta) kind = meta.isAdapter ? 'adapter' : 'model';

        const curated = CATALOG.some(m => m.repo === model.repo);
        if (!curated) {
          await registerCustomModel({
            ...model,
            sizeBytes: model.sizeBytes,
            kind,
            notes:
              kind === 'adapter'
                ? 'This is a LoRA adapter, not a model — it needs a base ' +
                  'model to work with.'
                : model.notes,
          });
        }
        throwIfCancelled();
        setDownloaded(prev => ({ ...prev, [model.id]: true }));
        applyRecord({
          ...recordFromModel(model, 'done'),
          received: lastReceived,
        });

        // Vision models ship a second file. It is downloaded with the same
        // speed setting and remains cancellable through the same handle.
        if (model.vision && model.companionFile) {
          try {
            const companion = downloadModel(
              model.repo,
              model.companionFile,
              p => {
                if (cancelledRef.current.has(key) || removedRef.current.has(key)) return;
                setProgress(prev => ({ ...prev, [key]: p }));
              },
              { maxBytesPerSecond: settings.downloadSpeedLimitBps },
            );
            ownHandle = companion;
            handles.current[key] = companion;
            await companion.promise;
            clearOwnHandle();
            throwIfCancelled();
          } catch {
            clearOwnHandle();
            if (cancelledRef.current.has(key) || removedRef.current.has(key)) {
              throw new Error('Download cancelled');
            }
            // The model itself is usable; a missing projector does not
            // invalidate the completed primary download.
          }
        }

        throwIfCancelled();
        await selectModel(model);
        await ensureModelLoaded(model);
      } catch (err) {
        // If a newer run already replaced this handle, its result is stale.
        if (ownHandle && handles.current[key] && handles.current[key] !== ownHandle) {
          return;
        }
        clearOwnHandle();
        pausedRef.current.delete(key);
        setPaused(prev => ({ ...prev, [key]: false }));
        const message = (err as Error).message;
        if (!removedRef.current.has(key)) {
          applyRecord({
            ...makeQueueRecord(
              model,
              message === 'Download cancelled' ? 'cancelled' : 'failed',
              lastReceived,
              lastTotal,
            ),
            error: message,
          });
          Alert.alert(
            message === 'Download cancelled' ? 'Download cancelled' : 'Download failed',
            message === 'Download cancelled'
              ? 'The download was stopped. Nothing was saved.'
              : message,
          );
        }
      } finally {
        if (!ownHandle || !handles.current[key] || handles.current[key] === ownHandle) {
          pausedRef.current.delete(key);
          setPaused(prev => ({ ...prev, [key]: false }));
          setProgress(prev => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }
        await refreshLocal();
      }
    },
    [
      freeSpace,
      refreshLocal,
      selectModel,
      ensureModelLoaded,
      registerCustomModel,
      applyRecord,
      makeQueueRecord,
      settings.downloadSpeedLimitBps,
      settings.downloadNetworkPolicy,
    ],
  );

  /** Rebuild a minimal entry from a queue record, for retry/cancel. */
  const queueEntry = useCallback(
    (r: QueueRecord): ModelEntry => ({
      ...r.model,
      params: '',
      quant: '',
      family: '',
      license: 'unknown',
      uncensored: false,
    }),
    [],
  );

  const cancelDownload = useCallback(
    (model: ModelEntry) => {
      const key = downloadKeyFor(model);
      cancelledRef.current.add(key);
      pausedRef.current.delete(key);
      setPaused(prev => ({ ...prev, [key]: false }));
      const handle = handles.current[key];
      try {
        if (handle) {
          // The native cancelled event settles the promise and writes the
          // cancelled queue record. Do not claim success before that event.
          handle.cancel();
          return;
        }

        // After a process restart there is no JS handle. Cancel is still a
        // real action: discard only resume data, never a finished model.
        void deletePartialModel(model.repo, model.file)
          .then(() => {
            if (!cancelledRef.current.has(key)) return;
            const record = queueRef.current.find(item => item.key === key);
            applyRecord({
              ...makeQueueRecord(
                model,
                'cancelled',
                record?.received,
                record?.total,
              ),
              error: undefined,
            });
          })
          .catch(err => {
            Alert.alert('Cancel failed', (err as Error).message);
          });
      } catch (err) {
        Alert.alert('Cancel failed', (err as Error).message);
      }
    },
    [applyRecord, makeQueueRecord],
  );

  const pauseDownload = useCallback((model: ModelEntry) => {
    try {
      const handle = handles.current[downloadKeyFor(model)];
      if (!handle) throw new Error('This download is not running.');
      handle.pause();
    } catch (err) {
      Alert.alert('Pause unavailable', (err as Error).message);
    }
  }, []);

  /** Load a model that is already on the device. */
  const handleLoad = useCallback(
    async (model: ModelEntry) => {
      await selectModel(model);
      await ensureModelLoaded(model);
    },
    [selectModel, ensureModelLoaded],
  );

  /**
   * Import a .gguf from the device and read its real metadata.
   * This is the path that makes the app model-agnostic — you don't have to
   * pick from a list, you hand it the file and it figures out what it is.
   */
  const handleImport = useCallback(async () => {
    setBusy(true);
    try {
      const [file] = await pick({
        type: ['application/octet-stream', '*/*'],
        mode: 'import',
        allowMultiSelection: false,
      });

      const copies = await keepLocalCopy({
        files: [{ uri: file.uri, fileName: file.name ?? 'model.gguf' }],
        destination: 'documentDirectory',
      });

      const copy = copies[0];
      if (copy.status !== 'success') {
        Alert.alert('Import failed', copy.copyError ?? 'Could not copy the file.');
        return;
      }

      const localPath = await importModelFile(
        copy.localUri,
        file.name ?? 'model.gguf',
      );

      // Read the GGUF header to learn what this file actually is.
      const meta = await readGgufMetadata(localPath);

      if (!meta) {
        // The file has been taken into the models directory but it is not
        // a model, and nothing will ever list it — so take it back out
        // again rather than leaving it on the device for good.
        try {
          await fs.unlink(localPath);
        } catch {
          // It could not be removed; the alert below still tells the
          // user what happened.
        }
        Alert.alert(
          'Not a GGUF file',
          'The file was copied, but its header could not be read. It may not be ' +
            'a GGUF model.',
        );
        return;
      }

      const stat = await fs.stat(localPath);
      const entry: ModelEntry = {
        id: `local:${file.name ?? localPath}`,
        name: meta.name ?? file.name ?? 'Imported model',
        repo: `local/${file.name ?? 'imported'}`,
        file: file.name ?? 'imported.gguf',
        params: meta.sizeLabel ?? formatParams(meta.parameterCount) ?? '',
        quant: meta.quant ?? '',
        family: familyFromArchitecture(meta.architecture),
        license: 'unknown',
        uncensored: meta.looksUncensored,
        sizeBytes: Number(stat.size),
        localPath,
        kind: meta.isAdapter ? 'adapter' : 'model',
        notes: meta.isAdapter
          ? 'Imported. This is a LoRA adapter, not a model — it needs a ' +
            'base model to work with, and cannot be loaded on its own.'
          : meta.hasChatTemplate
            ? 'Imported. Chat template detected.'
            : 'Imported. No chat template found — this is probably a base ' +
              'model, which will not follow instructions well.',
      };

      await registerCustomModel(entry);
      await selectModel(entry);

      if (meta.isAdapter) {
        // There is no point trying: llama.cpp will not load an adapter,
        // and the failure it reports says nothing about why.
        Alert.alert(
          'That is a LoRA adapter',
          `"${entry.name}" is an adapter, not a model. It is a small file ` +
            'that has to be applied to a base model, so there is nothing to ' +
            'load on its own. Import the base model as well.',
        );
      } else {
        await ensureModelLoaded(entry);
      }
      await refreshLocal();
    } catch (err) {
      if ((err as any)?.code === 'OPERATION_CANCELED') return;
      Alert.alert('Import failed', (err as Error).message);
    } finally {
      setBusy(false);
    }
  }, [registerCustomModel, selectModel, ensureModelLoaded, refreshLocal]);

  const handleDelete = useCallback(
    (model: ModelEntry) => {
      const key = downloadKeyFor(model);
      Alert.alert(
        'Delete model?',
        `${model.name} will be removed from this device. You can download it again.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              removedRef.current.add(key);
              cancelledRef.current.add(key);
              try {
                const handle = handles.current[key];
                if (handle) handle.cancel();
                pausedRef.current.delete(key);
                setPaused(prev => ({ ...prev, [key]: false }));
                dismissRecord(key);
                // An imported model lives under its own name, not under the
                // repo-and-file name a downloaded one gets.
                await deleteLocalModel(model);
                await removeCustomModel(model.id);
                await refreshLocal();
              } catch (err) {
                removedRef.current.delete(key);
                Alert.alert('Delete failed', (err as Error).message);
              }
            },
          },
        ],
      );
    },
    [removeCustomModel, refreshLocal, dismissRecord],
  );

  const uncensoredCount = catalogue.filter(m => m.uncensored).length;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <EvorezHeader
        title="Models"
        onBack={onBack}
        backLabel={backLabel}
        onAdd={handleImport}
        addLabel="Import a .gguf"
      />
      <IOSSegmented
        value={modelsTab}
        options={[
          { key: 'catalog', label: 'Catalog' },
          { key: 'installed', label: 'Installed' },
          { key: 'remote', label: 'Remote' },
        ]}
        onChange={setModelsTab}
      />

      <ScrollView
        style={styles.safe}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.searchField, { backgroundColor: colors.field }]}>
          <Icon name="search" size={21} color={colors.tertiary} />
          <TextInput
            style={[styles.searchInput, { color: theme.ink }, typography.body]}
            value={query}
            onChangeText={setQuery}
            placeholder="Model, format or quant"
            placeholderTextColor={colors.tertiary}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Filter models"
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Clear filter"
            >
              <Icon name="close" size={17} color={colors.tertiary} />
            </Pressable>
          ) : null}
        </View>

        <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.hubSections}
              keyboardShouldPersistTaps="handled"
            >
              {([
                ['discover', 'Discover'],
                ['recommended', 'Recommended'],
                ['installed', 'Installed'],
                ['downloads', 'Downloads'],
                ['cloud', 'Cloud'],
                ['favorites', 'Favorites'],
                ['imported', 'Imported'],
              ] as const).map(([key, label]) => (
                <Pressable
                  key={key}
                  onPress={() => {
                    const next = hubSection === key ? null : key;
                    setHubSection(next);
                    setModelsTab(
                      key === 'cloud'
                        ? 'remote'
                        : key === 'installed'
                          ? 'installed'
                          : 'catalog',
                    );
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Model Hub section: ${label}`}
                  accessibilityState={{ selected: hubSection === key }}
                  style={[
                    styles.hubSectionChip,
                    {
                      backgroundColor: hubSection === key ? theme.accentWash : colors.field,
                      borderColor: hubSection === key ? theme.accentBorder : theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.hubSectionText, { color: hubSection === key ? theme.accent : colors.secondary }]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.hubSections}
              keyboardShouldPersistTaps="handled"
            >
              {MODEL_FILTERS.map(filter => (
                <Pressable
                  key={filter.id}
                  onPress={() => setModelFilter(filter.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Model filter: ${filter.label}`}
                  accessibilityState={{ selected: modelFilter === filter.id }}
                  style={[
                    styles.hubSectionChip,
                    {
                      backgroundColor: modelFilter === filter.id ? theme.accentWash : colors.field,
                      borderColor: modelFilter === filter.id ? theme.accentBorder : theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.hubSectionText, { color: modelFilter === filter.id ? theme.accent : colors.secondary }]}>
                    {filter.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
        </>

        {modelsTab === 'installed' && !hubSection ? (
          <ListSection header="Settings">
            <ListRow
              title="Settings"
              detail="Advanced model and download settings"
              icon="sliders"
              onPress={onOpenSettings}
            />
            {onOpenCloud ? (
              <ListRow
                title="API providers"
                detail="Connect a cloud inference provider"
                icon="cloud"
                onPress={onOpenCloud}
                last
              />
            ) : null}
          </ListSection>
        ) : null}

        {modelsTab === 'installed' && !hubSection ? (
          <>
        <ListSection header="Device">
          <ListRow
            title="Memory"
            value={
              device ? `${(device.totalRamMb / 1024).toFixed(1)} GB` : 'Detecting…'
            }
            detail={
              device
                ? `${device.cores} cores${device.soc ? ` · ${device.soc}` : ''}`
                : 'Reading the device profile'
            }
          />
          <ListRow
            title="Usable for a model"
            value={
              device ? formatBytes(device.usableRamMb * 1024 * 1024) : '—'
            }
            detail={`${formatBytes(diskUsage)} used${
              freeSpace ? ` · ${formatBytes(freeSpace)} free` : ''
            }`}
            last
          />
        </ListSection>

        <ListSection header="Download speed">
          <IOSSlider
            label="Maximum download speed"
            value={settings.downloadSpeedLimitBps}
            min={0}
            max={100 * 1024 * 1024}
            step={1024 * 1024}
            format={value =>
              value === 0
                ? 'Unlimited'
                : `${Math.round(value / (1024 * 1024))} MB/s`
            }
            onChange={value =>
              updateSettings({ downloadSpeedLimitBps: Math.round(value) })
            }
          />
        </ListSection>

        <ListSection header="Download network">
          <IOSSegmented
            value={settings.downloadNetworkPolicy}
            options={[
              { key: 'any', label: 'Any' },
              { key: 'ask-mobile', label: 'Ask on mobile' },
              { key: 'wifi-only', label: 'Wi-Fi only' },
            ]}
            onChange={(value: DownloadNetworkPolicy) =>
              updateSettings({ downloadNetworkPolicy: value })
            }
          />
          <Text style={[styles.cardNotes, { color: colors.secondary }]}>
            Wi-Fi only fails closed when connectivity cannot be confirmed. Mobile-data confirmation is shown before a transfer.
          </Text>
        </ListSection>

        <ListSection>
          <ListRow
            title="Import a .gguf"
            detail={
              busy
                ? 'Reading the file…'
                : 'Read a model file already on this device'
            }
            icon="plus"
            onPress={handleImport}
            accessory={
              busy ? <ActivityIndicator color={theme.inkFaint} /> : undefined
            }
            last
          />
        </ListSection>
          </>
        ) : null}

        {(
          hubSection
            ? hubSection !== 'downloads'
            : modelsTab === 'catalog'
        ) ? (
        <View style={styles.popularSection}>
          <Text style={[styles.popularTitle, { color: colors.secondary }]}>
            {sectionTitle}
          </Text>
          {sorted.length ? (
            sorted.map(model =>
              model.cloud ? (
                <CloudModelCard
                  key={model.id}
                  model={model}
                  theme={theme}
                  active={selectedModel?.id === model.id && selectedModelReady}
                  onUse={() => handleLoad(model)}
                />
              ) : (
                <ModelCard
                  key={model.id}
                  favorite={favoriteIds.includes(model.id)}
                  onToggleFavorite={() => toggleFavorite(model.id)}
                  model={model}
                  theme={theme}
                  sizeBytes={model.sizeBytes}
                  usableRamBytes={
                    device ? device.usableRamMb * 1024 * 1024 : undefined
                  }
                  downloaded={!!downloaded[model.id] || isImportedModel(model)}
                  progress={progress[downloadKeyFor(model)]}
                  paused={!!paused[downloadKeyFor(model)]}
                  active={selectedModel?.id === model.id && selectedModelReady}
                  onLoad={() => handleLoad(model)}
                  onDownload={() => handleDownload(model)}
                  onCancel={() => cancelDownload(model)}
                  onPause={() => pauseDownload(model)}
                  onDelete={
                    downloaded[model.id] || isImportedModel(model)
                      ? () => handleDelete(model)
                      : undefined
                  }
                />
              ),
            )
          ) : (
            <Text style={[styles.empty, { color: theme.inkFaint }]}>
              {query
                ? `No models matched “${query}”.`
                : syncing
                  ? 'Syncing with HuggingFace…'
                  : 'Nothing to show yet. Pull to sync, or check your connection.'}
            </Text>
          )}
        </View>

        ) : null}

        {modelsTab !== 'remote' && !hubSection ? (
          <>
        {favorites.length ? (
          <ListSection header="Favorites">
            {favorites.map(model => (
              <ModelCard
                key={`fav:${model.id}`}
                model={model}
                theme={theme}
                sizeBytes={model.sizeBytes}
                usableRamBytes={
                  device ? device.usableRamMb * 1024 * 1024 : undefined
                }
                downloaded={!!downloaded[model.id]}
                progress={progress[downloadKeyFor(model)]}
                paused={!!paused[downloadKeyFor(model)]}
                active={selectedModel?.id === model.id && selectedModelReady}
                favorite
                onToggleFavorite={() => toggleFavorite(model.id)}
                onLoad={() => handleLoad(model)}
                onDownload={() => handleDownload(model)}
                onCancel={() => cancelDownload(model)}
                onPause={() => pauseDownload(model)}
                onDelete={downloaded[model.id] ? () => handleDelete(model) : undefined}
              />
            ))}
          </ListSection>
        ) : null}
          </>
        ) : null}

        {queue.length && (!hubSection || hubSection === 'downloads') ? (
          <ListSection header="Downloads">
            {queue.map(record => {
              const label =
                record.state === 'active'
                  ? 'Downloading…'
                  : record.state === 'paused'
                    ? 'Paused'
                    : record.state === 'interrupted'
                    ? 'Interrupted — the app closed before it finished'
                    : record.state === 'failed'
                      ? 'Failed'
                      : record.state === 'cancelled'
                        ? 'Stopped'
                        : 'Waiting';
              const eta = formatDownloadEta(
                record.received,
                record.total,
                progress[record.key]?.speed ?? 0,
              );
              return (
                <View key={record.key} style={styles.queueRow}>
                  <View style={styles.queueText}>
                    <Text
                      style={[styles.queueName, { color: theme.ink }]}
                      numberOfLines={1}
                    >
                      {record.model.name}
                    </Text>
                    <Text
                      style={[styles.queueMeta, { color: theme.inkFaint }]}
                      numberOfLines={2}
                    >
                      {record.error
                        ? `${label} · ${record.error}`
                        : record.state === 'active' && eta
                          ? `${label} · ${eta}`
                          : label}
                    </Text>
                  </View>
                  {record.state === 'active' || record.state === 'paused' ? (
                    <>
                      <Pressable
                        onPress={() =>
                          record.state === 'active'
                            ? pauseDownload(queueEntry(record))
                            : handleDownload(queueEntry(record))
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`${record.state === 'active' ? 'Pause' : 'Resume'} download of ${record.model.name}`}
                        style={[styles.queueButton, { borderColor: theme.border }]}
                      >
                        <Text style={[styles.queueButtonText, { color: theme.accent }]}>
                          {record.state === 'active' ? 'Pause' : 'Resume'}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => cancelDownload(queueEntry(record))}
                        accessibilityRole="button"
                        accessibilityLabel={`Cancel download of ${record.model.name}`}
                        style={[styles.queueButton, { borderColor: theme.border }]}
                      >
                        <Text style={[styles.queueButtonText, { color: theme.inkSoft }]}>
                          Cancel
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Pressable
                        onPress={() => handleDownload(queueEntry(record))}
                        accessibilityRole="button"
                        accessibilityLabel={`Retry download of ${record.model.name}`}
                        style={[styles.queueButton, { borderColor: theme.border }]}
                      >
                        <Text style={[styles.queueButtonText, { color: theme.accent }]}>
                          Retry
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => dismissRecord(record.key)}
                        accessibilityRole="button"
                        accessibilityLabel={`Dismiss ${record.model.name} download`}
                        hitSlop={8}
                        style={styles.queueDismiss}
                      >
                        <Icon name="close" size={15} color={theme.inkSoft} />
                      </Pressable>
                    </>
                  )}
                </View>
              );
            })}
          </ListSection>
        ) : null}

        {modelsTab !== 'remote' && !hubSection ? (
          <>
        {onDevice.length ? (
          <ListSection header="On this device">
            {onDevice.map(model => (
              <ModelCard
                key={`local:${model.id}`}
                favorite={favoriteIds.includes(model.id)}
                onToggleFavorite={() => toggleFavorite(model.id)}
                model={model}
                theme={theme}
                sizeBytes={model.sizeBytes}
                usableRamBytes={
                  device ? device.usableRamMb * 1024 * 1024 : undefined
                }
                downloaded
                progress={progress[downloadKeyFor(model)]}
                paused={!!paused[downloadKeyFor(model)]}
                active={selectedModel?.id === model.id && selectedModelReady}
                onLoad={() => handleLoad(model)}
                onDownload={() => handleDownload(model)}
                onCancel={() => cancelDownload(model)}
                onPause={() => pauseDownload(model)}
                onDelete={() => handleDelete(model)}
              />
            ))}
          </ListSection>
        ) : null}
          </>
        ) : null}

        {modelsTab === 'remote' && !hubSection ? (
          <ListSection header="API providers">
            <ListRow
              title="API providers"
              detail="Connect a cloud inference provider"
              icon="cloud"
              onPress={onOpenCloud}
            />
          </ListSection>
        ) : null}

        {modelsTab === 'remote' && !hubSection ? (
          <>
        {cloudModels.length ? (
          <ListSection header="In the cloud">
            {cloudModels.map(model => (
              <CloudModelCard
                key={model.id}
                model={model}
                theme={theme}
                active={selectedModel?.id === model.id && selectedModelReady}
                onUse={() => handleLoad(model)}
              />
            ))}
          </ListSection>
        ) : null}
          </>
        ) : null}

        {modelsTab === 'catalog' ? (
        <ListSection>
          <ListRow
            title="Show uncensored builds"
            value={`${uncensoredCount}`}
            accessory={
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: showUncensored ? theme.ink : theme.borderStrong,
                    backgroundColor: showUncensored ? theme.ink : 'transparent',
                  },
                ]}
              >
                {showUncensored ? (
                  <Icon name="check" size={11} color={theme.onAccent} />
                ) : null}
              </View>
            }
            onPress={() => setShowUncensored(s => !s)}
            last
          />
        </ListSection>

        ) : null}

        <View style={styles.sortWrap}>
          <SortChips value={sort} onChange={setSort} />
        </View>

        {/*
          The sync row. It says what the list is and what it is doing, so
          the list is never a mystery: "synced, 24 models" or "offline".
        */}
        <View style={styles.syncRow}>
          <View style={styles.syncTextWrap}>
            <Text style={[styles.syncTitle, { color: theme.ink }, typography.body]}>
              {syncing
                ? 'Syncing with HuggingFace…'
                : syncError || `Synced with HuggingFace · ${catalogue.length} models`}
            </Text>
          </View>
          <Pressable
            onPress={sync}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Sync models with HuggingFace"
            style={[styles.refreshButton, { borderColor: theme.border }]}
          >
            {syncing ? (
              <ActivityIndicator size="small" color={theme.inkSoft} />
            ) : (
              <Icon name="refresh" size={16} color={theme.inkSoft} />
            )}
          </Pressable>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * A model that runs on a provider.
 *
 * The card is simpler than a local one: there is nothing to download and
 * nothing to delete, so the only action is "Use it". The provider and
 * the model id are both on the card, because a person with two
 * providers needs to know which is which.
 */
function CloudModelCard({
  model,
  theme,
  active,
  onUse,
}: {
  model: ModelEntry;
  theme: ReturnType<typeof useTheme>;
  active: boolean;
  onUse: () => void;
}) {
  const providerName =
    CLOUD_PROVIDERS.find(p => p.id === model.cloud?.providerId)?.name ??
    model.cloud?.providerId ??
    'provider';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: active ? theme.surface : theme.surfaceSunken,
          borderColor: active ? theme.ink : theme.border,
        },
      ]}
    >
      <View style={styles.cardHeader}>
        <Text style={[styles.cardName, { color: theme.ink }, typography.body]}>
          {model.name}
        </Text>
        <View style={[styles.badge, { backgroundColor: theme.accentWash }]}>
          <Text style={[styles.badgeText, { color: theme.inkSoft }]}>CLOUD</Text>
        </View>
      </View>

      <Text style={[styles.cardMeta, { color: theme.inkFaint }]}>
        {providerName} · runs on the provider's server
      </Text>

      <Text style={[styles.repo, { color: theme.inkFaint }]} numberOfLines={1}>
        {model.cloud?.modelId}
      </Text>

      <View style={styles.statsRow}>
        <Text style={[styles.stat, { color: theme.inkFaint }]}>
          {active ? '✓ in use' : 'ready to use'}
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={onUse}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: theme.accentFill,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Use ${model.name}`}
        >
          <Text style={[styles.buttonText, { color: theme.onAccent }]}>
            {active ? 'In use' : 'Use'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * One model, and the action that applies to it right now.
 *
 * A model on the device offers Load; one that is not offers Download.
 * The card never asks the user to go and look for it somewhere else.
 */
function ModelCard({
  model,
  theme,
  sizeBytes,
  usableRamBytes,
  downloaded,
  progress,
  paused,
  active,
  favorite,
  onToggleFavorite,
  onLoad,
  onDownload,
  onCancel,
  onPause,
  onDelete,
}: {
  model: ModelEntry;
  theme: ReturnType<typeof useTheme>;
  /** True when this model is a favourite (filled heart). */
  favorite?: boolean;
  onToggleFavorite?: () => void;
  sizeBytes?: number;
  /** RAM the device probe reports as usable for a model (fit rating). */
  usableRamBytes?: number;
  downloaded: boolean;
  progress?: DownloadProgress;
  paused?: boolean;
  active: boolean;
  onLoad: () => void;
  onDownload: () => void;
  onCancel: () => void;
  onPause: () => void;
  onDelete?: () => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(true);
  const colors = evorezColors(theme);
  const fit = fitEstimate(sizeBytes, usableRamBytes, {
    contextSize: 2048,
  });
  const ramNeeded = Math.round(fit.requiredBytes / (1024 * 1024));
  const imported = isImportedModel(model);
  const logoColor = model.family.includes('Qwen')
    ? '#3478F6'
    : model.family.includes('Gemma')
      ? '#FFFFFF'
      : model.family.includes('LFM')
        ? '#F2F2F7'
        : colors.secondary;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: active ? colors.selected : colors.card,
          borderColor: 'transparent',
        },
      ]}
    >
      <View style={styles.modelTop}>
        <View style={[styles.modelLogo, { backgroundColor: colors.iconWell }]}>
          {model.family.includes('Gemma') ? (
            <Text style={styles.gemmaMark}>G</Text>
          ) : (
            <BrandMark size={40} color={logoColor} />
          )}
        </View>
        <View style={styles.modelTitleBlock}>
          <View style={styles.modelTitleRow}>
            <Text
              style={[styles.cardName, { color: colors.ink }]}
              numberOfLines={1}
            >
              {model.name}
            </Text>
            <Text style={[styles.cardSize, { color: colors.secondary }]}>
              • {formatBytes(sizeBytes)}
            </Text>
          </View>
          <EvorezBadge label="GGUF" color={colors.secondary} outlined />
        </View>
      </View>

      <View style={styles.modelDetailRow}>
        <Text style={[styles.quant, { color: colors.secondary }]}>
          {model.quant || 'GGUF'}
        </Text>
        <Pressable
          onPress={() => setDetailsOpen(value => !value)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`${detailsOpen ? 'Hide' : 'Show'} details for ${model.name}`}
          style={styles.detailsButton}
        >
          <Icon
            name={detailsOpen ? 'chevronDown' : 'chevronRight'}
            size={19}
            color={colors.tertiary}
          />
        </Pressable>
      </View>

      {detailsOpen ? (
        <>
          {model.notes ? (
            <Text style={[styles.cardNotes, { color: colors.secondary }]}>
              {model.notes}
            </Text>
          ) : null}
          <View style={styles.statsRow}>
            {downloaded ? (
              <Text style={[styles.stat, { color: colors.tertiary }]}>
                ✓ downloaded
              </Text>
            ) : null}
            {ramNeeded > 0 ? (
              <Text style={[styles.stat, { color: colors.tertiary }]}>
                ~{ramNeeded} MB RAM
              </Text>
            ) : null}
            {fit.level !== 'unknown' ? (
              <Text
                accessibilityLabel={`${fit.label}. ${fit.assumptions.join(' ')}`}
                style={[
                  styles.stat,
                  {
                    color:
                      fit.level === 'too-big'
                        ? colors.danger
                        : colors.tertiary,
                  },
                ]}
              >
                {fit.label}
              </Text>
            ) : null}
            {model.likes ? (
              <Text style={[styles.stat, { color: colors.tertiary }]}>
                ♥ {model.likes.toLocaleString()}
              </Text>
            ) : null}
          </View>
        </>
      ) : null}

      <View style={styles.capabilityRow}>
        <View style={styles.capabilityBadges}>
          {model.vision ? (
            <EvorezBadge label="vision" color="#64D2FF" />
          ) : null}
          {model.thinking ? (
            <EvorezBadge label="thinking" color="#BF5AF2" />
          ) : null}
          {model.uncensored ? (
            <EvorezBadge label="uncensored" color="#FF9F0A" />
          ) : null}
          {model.multilingual ? (
            <EvorezBadge label="multilingual" color={colors.secondary} />
          ) : null}
        </View>
        {onToggleFavorite ? (
          <Pressable
            onPress={onToggleFavorite}
            accessibilityRole="button"
            accessibilityLabel={
              favorite
                ? `Remove ${model.name} from favorites`
                : `Add ${model.name} to favorites`
            }
            accessibilityState={{ selected: !!favorite }}
            hitSlop={8}
            style={styles.favoriteButton}
          >
            <Icon
              name="heart"
              size={19}
              color={favorite ? '#FF375F' : colors.tertiary}
            />
          </Pressable>
        ) : null}
      </View>

      {progress ? (
        <View style={styles.progressWrap}>
          <View style={[styles.progressTrack, { backgroundColor: colors.iconWell }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: colors.secondary,
                  width: `${Math.round((progress.fraction ?? 0) * 100)}%`,
                },
              ]}
            />
          </View>
          <Text style={[styles.progressText, { color: colors.secondary }]}>
            {paused ? 'Paused · ' : ''}
            {describeProgress(progress)}
          </Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        {progress ? (
          <>
            {!paused ? <ActivityIndicator color={colors.secondary} /> : null}
            <Pressable
              onPress={paused ? onDownload : onPause}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`${paused ? 'Resume' : 'Pause'} the download of ${model.name}`}
            >
              <Text style={[styles.deleteText, { color: colors.ink }]}>
                {paused ? 'Resume' : 'Pause'}
              </Text>
            </Pressable>
            <Pressable
              onPress={onCancel}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Cancel the download of ${model.name}`}
            >
              <Text style={[styles.deleteText, { color: colors.secondary }]}>
                Cancel
              </Text>
            </Pressable>
          </>
        ) : downloaded && model.kind === 'adapter' ? (
          <Text style={[styles.missingText, { color: colors.tertiary }]}>
            Needs a base model
          </Text>
        ) : downloaded ? (
          <Pressable
            onPress={onLoad}
            style={[styles.button, styles.fullButton, { backgroundColor: colors.selected }]}
            accessibilityRole="button"
            accessibilityLabel={`Load ${model.name}`}
          >
            <Text style={[styles.buttonText, { color: colors.ink }]}>
              {active ? 'Loaded' : 'Load'}
            </Text>
          </Pressable>
        ) : imported ? (
          <Text style={[styles.missingText, { color: colors.tertiary }]}>
            File is missing
          </Text>
        ) : (
          <Pressable
            onPress={onDownload}
            style={[styles.button, styles.fullButton, { backgroundColor: colors.selected }]}
            accessibilityRole="button"
            accessibilityLabel={`Download ${model.name}`}
          >
            <Text style={[styles.buttonText, { color: colors.ink }]}>
              Download
            </Text>
          </Pressable>
        )}

        {onDelete && !progress ? (
          <Pressable
            onPress={onDelete}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${model.name}`}
            style={styles.deleteButton}
          >
            <Text style={[styles.deleteText, { color: colors.danger }]}>
              Delete
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * What the progress line says while a model is downloading.
 *
 * A percentage on its own is not enough: it does not say how big the
 * file is, how fast it is arriving, or — when the server did not send a
 * length — how much has come down so far.
 */
function describeProgress(p: DownloadProgress): string {
  const done = formatBytes(p.received);
  if (p.total > 0) {
    const percent = Math.round(p.fraction * 100);
    const speed = p.speed > 0 ? ` · ${formatBytes(p.speed)}/s` : '';
    return `${percent}% · ${done} of ${formatBytes(p.total)}${speed}`;
  }
  // No content length: show what has arrived so far.
  const speed = p.speed > 0 ? ` · ${formatBytes(p.speed)}/s` : '';
  return `${done}${speed}`;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit >= 2 && value < 10 ? 2 : value >= 100 || unit === 0 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unit]}`;
}

const styles = StyleSheet.create({
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  queueText: { flex: 1, minWidth: 0 },
  queueName: { fontSize: 15, fontWeight: '500' },
  queueMeta: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  queueButton: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  queueButtonText: { fontSize: 13, fontWeight: '600' },
  queueDismiss: { padding: spacing.xs },
  safe: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  hubSections: { gap: spacing.xs, paddingVertical: spacing.xs },
  hubSectionChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  hubSectionText: { ...typography.caption, fontWeight: '600' },

  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  syncTextWrap: { flex: 1 },
  syncTitle: { fontWeight: '500' },
  syncSub: { marginTop: 2 },
  refreshButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },

  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: spacing.lg,
    height: 52,
    marginBottom: spacing.xl,
  },
  popularSection: { marginBottom: spacing.lg },
  popularTitle: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    marginLeft: spacing.xs,
    marginBottom: spacing.md,
  },
  searchInput: { flex: 1, padding: 0, marginLeft: spacing.sm },

  sortWrap: { marginBottom: spacing.md },

  checkbox: {
    width: 20,
    height: 20,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  empty: { fontSize: 13.5, paddingVertical: spacing.lg, textAlign: 'center' },

  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  modelTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  modelLogo: {
    width: 48,
    height: 48,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gemmaMark: { color: '#4285F4', fontSize: 27, fontWeight: '700' },
  modelTitleBlock: { flex: 1, minWidth: 0, gap: spacing.sm },
  modelTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardSize: { fontSize: 13, flexShrink: 0 },
  modelDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    minHeight: 30,
  },
  quant: { fontSize: 16, marginLeft: spacing.xl },
  detailsButton: { padding: spacing.xs },
  capabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(142,142,147,0.25)',
    paddingTop: spacing.md,
    marginTop: spacing.md,
    minHeight: 48,
  },
  capabilityBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  cardName: { marginRight: spacing.sm, flexShrink: 1, fontWeight: '500' },
  favoriteButton: { marginLeft: 'auto', padding: spacing.xs },
  badge: { borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2, marginRight: 4 },
  badgeText: { fontSize: 9.5, fontWeight: '600', letterSpacing: 0.4 },
  cardMeta: { fontSize: 12, marginTop: 4 },
  repo: { fontSize: 11, marginTop: 2 },
  cardNotes: { fontSize: 12, lineHeight: 17, marginTop: 6 },

  statsRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
  stat: { fontSize: 11, marginRight: spacing.md, fontVariant: ['tabular-nums'] },

  progressWrap: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  progressTrack: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%' },
  progressText: { fontSize: 11, marginLeft: spacing.sm },

  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: spacing.md,
  },
  button: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 1,
    minHeight: 36,
  },
  buttonText: { fontWeight: '500', fontSize: 16, textAlign: 'center' },
  fullButton: { width: '100%', minHeight: 48, justifyContent: 'center' },
  deleteButton: { alignSelf: 'center', paddingVertical: spacing.xs },
  deleteText: { fontSize: 13, fontWeight: '500' },
  missingText: { fontSize: 12, fontWeight: '500' },

  footnote: { fontSize: 11, lineHeight: 16, marginTop: spacing.lg },
});
