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
  isImportedModel,
  modelLocalPath,
  modelsDiskUsage,
  type DownloadHandle,
  type DownloadProgress,
} from '../llama/downloader';
import { fitRating } from '../llama/fit';
import {
  loadQueue,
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
import { CLOUD_PROVIDERS } from '../llama/cloud/providers';
import {
  buildCloudEntries,
  useCloudCatalogs,
} from '../llama/cloud/catalog';
import { Icon } from '../components/Icon';
import { SortChips } from '../components/SortChips';
import { LargeTitle } from '../components/NavBar';
import { ListRow, ListSection } from '../components/ListSection';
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
export function ModelsScreen() {
  const theme = useTheme();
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
  const [diskUsage, setDiskUsage] = useState(0);
  const [freeSpace, setFreeSpace] = useState<number | undefined>();
  const [showUncensored, setShowUncensored] = useState(true);
  const [sort, setSort] = useState<ModelSort>('likes');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  /** What the Hub offered us the last time we synced. */
  const [discoveries, setDiscoveries] = useState<Discovery[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  /** The running download for each model, so it can be cancelled. */
  const handles = useRef<Record<string, DownloadHandle | undefined>>({});
  /** Models the user stopped, so the message says so. */
  const cancelled = useRef<Set<string>>(new Set());

  // Persistent download records (V2 section 07): restored on open,
  // with anything cut off mid-download shown as interrupted.
  const [queue, setQueue] = useState<QueueRecord[]>([]);
  const queueRef = useRef<QueueRecord[]>([]);
  const applyRecord = useCallback((record: QueueRecord) => {
    queueRef.current = record.state === 'done'
      ? queueRef.current.filter(r => r.key !== record.key)
      : [record, ...queueRef.current.filter(r => r.key !== record.key)];
    setQueue(queueRef.current);
    void saveQueue(queueRef.current);
  }, []);
  useEffect(() => {
    let alive = true;
    loadQueue().then(records => {
      if (!alive) return;
      queueRef.current = records;
      setQueue(records);
    });
    return () => {
      alive = false;
    };
  }, []);
  const dismissRecord = useCallback(
    (key: string) => {
      queueRef.current = queueRef.current.filter(r => r.key !== key);
      setQueue(queueRef.current);
      void saveQueue(queueRef.current);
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalogue.filter(model => {
      if (!showUncensored && model.uncensored) return false;
      if (!q) return true;
      return (
        model.name.toLowerCase().includes(q) ||
        model.repo.toLowerCase().includes(q) ||
        model.family.toLowerCase().includes(q) ||
        (model.params ?? '').toLowerCase().includes(q)
      );
    });
  }, [catalogue, showUncensored, query]);

  const sorted = useMemo(
    () => sortModels(filtered, sort, sizeOf),
    [filtered, sort, sizeOf],
  );

  /**
   * The models that run on a provider.
   *
   * They sit in the Models section beside the local ones, because that
   * is where a person looks for a model — whether it is on the phone or
   * not is a detail of where it runs.
   */
  const { catalogs: cloudCatalogs, refresh: refreshCloudCatalogs } =
    useCloudCatalogs(cloudProviders, settings.allowCloudModels);

  const cloudModels = useMemo(
    () => buildCloudEntries(cloudProviders, cloudCatalogs),
    [cloudProviders, cloudCatalogs],
  );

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
      ...catalogue.filter(m => downloaded[m.id]),
    ]) {
      if (seen.has(model.id)) continue;
      seen.add(model.id);
      models.push(model);
    }
    return models;
  }, [customModels, catalogue, downloaded]);

  /** Favourited models from the whole catalogue (V2 section 06). */
  const favorites = useMemo(
    () => catalogue.filter(m => favoriteIds.includes(m.id)),
    [catalogue, favoriteIds],
  );

  const handleDownload = useCallback(
    async (model: ModelEntry) => {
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

      const size = model.sizeBytes;
      if (freeSpace && size && freeSpace < size * 1.2) {
        Alert.alert(
          'Not enough storage',
          `This model needs about ${formatBytes(size)} but only ` +
            `${formatBytes(freeSpace)} is free.`,
        );
        return;
      }

      // A second download for the same model would write to the same
      // staging file: the two would overwrite each other and whichever
      // finished first would move a half-written file into place. The
      // card only shows the spinner once a progress event arrives, so
      // without this the button stayed tappable for the whole of a fast
      // failure and a second tap landed on top of the first.
      if (handles.current[model.id]) {
        Alert.alert(
          'Already downloading',
          `"${model.name}" is already downloading. Wait for it to finish, ` +
            'or cancel it first.',
        );
        return;
      }

      let lastReceived = 0;
      try {
        // Mark the model as downloading straight away. Waiting for the
        // first progress event left the card looking idle — and
        // tappable — while the download was already running.
        setProgress(prev => ({
          ...prev,
          [model.id]: { received: 0, total: 0, fraction: 0, speed: 0 },
        }));
        applyRecord(recordFromModel(model, 'active'));

        const handle = downloadModel(
          model.repo,
          model.file,
          p => {
            lastReceived = p.received;
            setProgress(prev => ({ ...prev, [model.id]: p }));
          },
          {
            expectedSha256: model.sha256,
            expectedSizeBytes: size,
          },
        );
        handles.current[model.id] = handle;
        const savedTo = await handle.promise;
        handles.current[model.id] = undefined;

        // Look at what actually arrived. A repository can ship a LoRA
        // adapter under a name that looks like a model, and an adapter
        // cannot be loaded — so the card says so instead of offering a
        // Load button that can only fail.
        let kind = model.kind;
        const meta = await readGgufMetadata(savedTo);
        if (meta) {
          kind = meta.isAdapter ? 'adapter' : 'model';
        }

        // A model fetched from the Hub is remembered, so the model picker
        // in the chat can offer it on the next launch. The curated builds
        // are already in the app, so they are not registered twice.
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
        setDownloaded(prev => ({ ...prev, [model.id]: true }));
        applyRecord({
          ...recordFromModel(model, 'done'),
          received: lastReceived,
        });

        // Vision models ship a second file — the mmproj projector
        // that maps images into the model. Fetch it alongside so
        // the pair is complete on disk. Honestly: this build does
        // not load the projector into a chat session yet (036.7),
        // so the file changes nothing today except being ready —
        // and the chat refuses image sends to local models with
        // that reason rather than pretending.
        if (model.vision && model.companionFile) {
          try {
            const companion = downloadModel(
              model.repo,
              model.companionFile,
              p => setProgress(prev => ({ ...prev, [model.id]: p })),
            );
            handles.current[model.id] = companion;
            await companion.promise;
            handles.current[model.id] = undefined;
          } catch {
            // The model itself downloaded fine; a missing projector
            // only affects on-device vision, not wired yet.
          }
        }

        await selectModel(model);
        await ensureModelLoaded(model);
      } catch (err) {
        handles.current[model.id] = undefined;
        cancelled.current.delete(model.id);
        const message = (err as Error).message;
        applyRecord({
          ...recordFromModel(
            model,
            message === 'Download cancelled' ? 'cancelled' : 'failed',
          ),
          received: lastReceived ?? 0,
          error: message,
        });
        Alert.alert(
          message === 'Download cancelled' ? 'Download cancelled' : 'Download failed',
          message === 'Download cancelled'
            ? 'The download was stopped. Nothing was saved.'
            : message,
        );
      } finally {
        setProgress(prev => {
          const next = { ...prev };
          delete next[model.id];
          return next;
        });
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
    ],
  );

  /** Stop a download that is already running. */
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

  const cancelDownload = useCallback((model: ModelEntry) => {
    cancelled.current.add(model.id);
    handles.current[model.id]?.cancel();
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
      Alert.alert(
        'Delete model?',
        `${model.name} will be removed from this device. You can download it again.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              // An imported model lives under its own name, not under the
              // repo-and-file name a downloaded one gets.
              await deleteLocalModel(model);
              await removeCustomModel(model.id);
              await refreshLocal();
            },
          },
        ],
      );
    },
    [removeCustomModel, refreshLocal],
  );

  const uncensoredCount = catalogue.filter(m => m.uncensored).length;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // Android draws a solid grey scroll indicator on the edge of the
        // screen. iOS's fades away after a moment and is barely there to
        // begin with, so the app does not show one at all.
        showsVerticalScrollIndicator={false}
      >
        <LargeTitle>Models</LargeTitle>

        {/*
          The sync row. It says what the list is and what it is doing, so
          the list is never a mystery: "synced, 24 models" or "offline".
        */}
        <View style={styles.syncRow}>
          <View style={styles.syncTextWrap}>
            <Text style={[styles.syncTitle, { color: theme.ink }, typography.body]}>
              {syncing
                ? 'Syncing with HuggingFace…'
                : syncError
                  ? 'Could not sync with HuggingFace'
                  : `Synced with HuggingFace · ${catalogue.length} models`}
            </Text>
            <Text style={[styles.syncSub, { color: theme.inkFaint }, typography.caption1]}>
              {syncError
                ? syncError
                : 'The most-liked builds on the Hub, already downloaded or one tap away.'}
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

        <View style={[styles.searchField, { backgroundColor: theme.surfaceSunken }]}>
          <Icon name="search" size={17} color={theme.inkFaint} />
          <TextInput
            style={[styles.searchInput, { color: theme.ink }, typography.body]}
            value={query}
            onChangeText={setQuery}
            placeholder="Filter models…"
            placeholderTextColor={theme.inkFaint}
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
              <Icon name="close" size={15} color={theme.inkFaint} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.sortWrap}>
          <SortChips value={sort} onChange={setSort} />
        </View>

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
                progress={progress[model.id]}
                active={selectedModel?.id === model.id && selectedModelReady}
                favorite
                onToggleFavorite={() => toggleFavorite(model.id)}
                onLoad={() => handleLoad(model)}
                onDownload={() => handleDownload(model)}
                onCancel={() => cancelDownload(model)}
              />
            ))}
          </ListSection>
        ) : null}

        {queue.length ? (
          <ListSection header="Downloads">
            {queue.map(record => {
              const label =
                record.state === 'active'
                  ? 'Downloading…'
                  : record.state === 'interrupted'
                    ? 'Interrupted — the app closed before it finished'
                    : record.state === 'failed'
                      ? 'Failed'
                      : record.state === 'cancelled'
                        ? 'Stopped'
                        : 'Waiting';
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
                        : label}
                    </Text>
                  </View>
                  {record.state === 'active' ? (
                    <Pressable
                      onPress={() => cancelDownload(queueEntry(record))}
                      accessibilityRole="button"
                      accessibilityLabel={`Cancel download of ${record.model.name}`}
                      style={[styles.queueButton, { borderColor: theme.border }]}
                    >
                      <Text style={[styles.queueButtonText, { color: theme.inkSoft }]}>
                        Stop
                      </Text>
                    </Pressable>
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
                progress={progress[model.id]}
                active={selectedModel?.id === model.id && selectedModelReady}
                onLoad={() => handleLoad(model)}
                onDownload={() => handleDownload(model)}
                onCancel={() => cancelDownload(model)}
                onDelete={
                  isImportedModel(model) ? () => handleDelete(model) : undefined
                }
              />
            ))}
          </ListSection>
        ) : null}

        {cloudModels.length ? (
          <ListSection
            header="In the cloud"
            footer="These run on a provider rather than on this phone. Pick one to use it in the chat."
          >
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

        <ListSection header="HuggingFace">
          {sorted.length ? (
            sorted.map(model => (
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
                downloaded={!!downloaded[model.id]}
                progress={progress[model.id]}
                active={selectedModel?.id === model.id && selectedModelReady}
                onLoad={() => handleLoad(model)}
                onDownload={() => handleDownload(model)}
                onCancel={() => cancelDownload(model)}
              />
            ))
          ) : (
            <Text style={[styles.empty, { color: theme.inkFaint }]}>
              {query
                ? `No models matched “${query}”.`
                : syncing
                  ? 'Syncing with HuggingFace…'
                  : 'Nothing to show yet. Pull to sync, or check your connection.'}
            </Text>
          )}
        </ListSection>

        <ListSection>
          <ListRow
            title="Show uncensored builds"
            value={`${uncensoredCount}`}
            detail="Models published without content filters"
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

        <Text style={[styles.footnote, { color: theme.inkFaint }]}>
          Sizes come live from the HuggingFace Hub, and the order is by the
          community's likes unless you change it. Imported files are read
          directly: the app parses the GGUF header to show the real name,
          family and quantisation. Never bundle a GGUF in the APK — download
          it on first run instead.
        </Text>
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
              backgroundColor: active ? theme.accentWash : theme.accentFill,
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
  active,
  favorite,
  onToggleFavorite,
  onLoad,
  onDownload,
  onCancel,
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
  active: boolean;
  onLoad: () => void;
  onDownload: () => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const ramNeeded = Math.round(((sizeBytes ?? 0) / (1024 * 1024)) * 1.5);
  const fit = fitRating(sizeBytes, usableRamBytes);
  const imported = isImportedModel(model);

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
        {model.uncensored ? (
          <View style={[styles.badge, { backgroundColor: theme.emberWash }]}>
            <Text style={[styles.badgeText, { color: theme.ember }]}>
              UNCENSORED
            </Text>
          </View>
        ) : null}
        {model.vision ? (
          <View style={[styles.badge, { backgroundColor: theme.accentWash }]}>
            <Text style={[styles.badgeText, { color: theme.inkSoft }]}>
              VISION
            </Text>
          </View>
        ) : null}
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
              size={17}
              color={favorite ? theme.ember : theme.inkFaint}
            />
          </Pressable>
        ) : null}
      </View>

      <Text style={[styles.cardMeta, { color: theme.inkFaint }]}>
        {model.params ? `${model.params} · ` : ''}
        {model.quant ? `${model.quant} · ` : ''}
        {model.family} · {model.license}
      </Text>

      <Text style={[styles.repo, { color: theme.inkFaint }]} numberOfLines={1}>
        {model.repo}
      </Text>

      {model.notes ? (
        <Text style={[styles.cardNotes, { color: theme.inkSoft }]}>
          {model.notes}
        </Text>
      ) : null}

      <View style={styles.statsRow}>
        <Text style={[styles.stat, { color: theme.inkFaint }]}>
          {downloaded ? '✓ downloaded' : formatBytes(sizeBytes)}
        </Text>
        {ramNeeded > 0 ? (
          <Text style={[styles.stat, { color: theme.inkFaint }]}>
            ~{ramNeeded} MB RAM
          </Text>
        ) : null}
        {fit.level !== 'unknown' ? (
          <Text
            style={[
              styles.stat,
              {
                color:
                  fit.level === 'too-big'
                    ? theme.ember
                    : fit.level === 'tight'
                      ? theme.inkSoft
                      : theme.inkFaint,
              },
            ]}
          >
            {fit.label}
          </Text>
        ) : null}
        {model.likes ? (
          <Text style={[styles.stat, { color: theme.inkFaint }]}>
            ♥ {model.likes.toLocaleString()}
          </Text>
        ) : null}
      </View>

      {progress ? (
        <View style={styles.progressWrap}>
          <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: theme.accent,
                  width: `${Math.round((progress.fraction ?? 0) * 100)}%`,
                },
              ]}
            />
          </View>
          <Text style={[styles.progressText, { color: theme.inkFaint }]}>
            {describeProgress(progress)}
          </Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        {progress ? (
          <>
            <ActivityIndicator color={theme.ink} />
            <Pressable
              onPress={onCancel}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Cancel the download of ${model.name}`}
            >
              <Text style={[styles.deleteText, { color: theme.inkSoft }]}>
                Cancel
              </Text>
            </Pressable>
          </>
        ) : downloaded && model.kind === 'adapter' ? (
          // A LoRA cannot be loaded on its own, so there is no button
          // that could work. Saying so is better than a button that
          // fails.
          <Text style={[styles.missingText, { color: theme.inkFaint }]}>
            Needs a base model
          </Text>
        ) : downloaded ? (
          <Pressable
            onPress={onLoad}
            style={[styles.button, { backgroundColor: theme.accentFill }]}
            accessibilityRole="button"
            accessibilityLabel={`Load ${model.name}`}
          >
            <Text style={[styles.buttonText, { color: theme.onAccent }]}>
              {active ? 'Loaded' : 'Load'}
            </Text>
          </Pressable>
        ) : imported ? (
          // The file was imported and then removed from the device. There
          // is nowhere to fetch it from, so all that is left is to delete
          // the entry and import it again.
          <Text style={[styles.missingText, { color: theme.inkFaint }]}>
            File is missing
          </Text>
        ) : (
          <Pressable
            onPress={onDownload}
            style={[styles.button, { backgroundColor: theme.accentFill }]}
            accessibilityRole="button"
            accessibilityLabel={`Download ${model.name}`}
          >
            <Text style={[styles.buttonText, { color: theme.onAccent }]}>
              Download
            </Text>
          </Pressable>
        )}

        {onDelete ? (
          <Pressable
            onPress={onDelete}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${model.name}`}
          >
            <Text style={[styles.deleteText, { color: theme.danger }]}>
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
  return `${value.toFixed(value >= 100 || unit === 0 ? 0 : 1)} ${units[unit]}`;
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
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 36,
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
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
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
  buttonText: { fontWeight: '500', fontSize: 13 },
  deleteText: { fontSize: 12, fontWeight: '500' },
  missingText: { fontSize: 12, fontWeight: '500' },

  footnote: { fontSize: 11, lineHeight: 16, marginTop: spacing.lg },
});
