import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { pick, keepLocalCopy } from '@react-native-documents/picker';
import * as fs from '../llama/fs';
import { CATALOG } from '../llama/catalog';
import { listRepoFiles } from '../llama/hf';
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
import {
  familyFromArchitecture,
  formatParams,
  readGgufMetadata,
} from '../llama/gguf';
import { sortModels, type ModelSort } from '../llama/sort';
import { Icon } from '../components/Icon';
import { SortChips } from '../components/SortChips';
import { LargeTitle } from '../components/NavBar';
import { ListRow, ListSection } from '../components/ListSection';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import type { ModelEntry } from '../types';

/**
 * Models screen.
 *
 * Three ways to get a model:
 *   1. Download one of the curated builds.
 *   2. Discover any GGUF on HuggingFace (the Discover tab).
 *   3. Import a .gguf you already have — we read its real metadata out of
 *      the file header, so it shows up with its true name, family, quant and
 *      parameter count. That's what makes *any* model work, not just the
 *      ones we happened to list.
 */
export function ModelsScreen({
  onOpenDiscover,
}: {
  onOpenDiscover?: () => void;
}) {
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
  } = useApp();

  const [sizes, setSizes] = useState<Record<string, number>>({});
  const [downloaded, setDownloaded] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<Record<string, DownloadProgress>>({});
  const [diskUsage, setDiskUsage] = useState(0);
  const [freeSpace, setFreeSpace] = useState<number | undefined>();
  const [showUncensored, setShowUncensored] = useState(true);
  const [sort, setSort] = useState<ModelSort>('ram-asc');
  const [busy, setBusy] = useState(false);

  /** The running download for each model, so it can be cancelled. */
  const handles = useRef<Record<string, DownloadHandle | undefined>>({});
  /** Models the user stopped, so the message says so. */
  const cancelled = useRef<Set<string>>(new Set());

  const refreshLocal = useCallback(async () => {
    const next: Record<string, boolean> = {};
    for (const m of [...customModels, ...CATALOG]) {
      next[m.id] = await fs.exists(modelLocalPath(m));
    }
    setDownloaded(next);
    setDiskUsage(await modelsDiskUsage());
    setFreeSpace(await freeDiskBytes());
  }, [customModels]);

  useEffect(() => {
    refreshLocal();
  }, [refreshLocal]);

  // Pull real byte sizes from the HuggingFace API.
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

  const visible = useMemo(() => {
    const all = [...customModels, ...CATALOG];
    return showUncensored ? all : all.filter(m => !m.uncensored);
  }, [showUncensored, customModels]);

  /**
   * The order of the list.
   *
   * Sizes come from the HuggingFace API for the curated models and from the
   * file on disk for imported ones, so the sort works on a resolver rather
   * than on a field.
   */
  const sizeOf = useCallback(
    (model: ModelEntry) => sizes[model.id] ?? model.sizeBytes ?? 0,
    [sizes],
  );

  const sorted = useMemo(
    () =>
      sortModels(
        visible,
        sort,
        sizeOf,
        model => !!downloaded[model.id],
      ),
    [visible, sort, sizeOf, downloaded],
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

      const size = sizes[model.id];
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

      try {
        // Mark the model as downloading straight away. Waiting for the
        // first progress event left the card looking idle — and
        // tappable — while the download was already running.
        setProgress(prev => ({
          ...prev,
          [model.id]: { received: 0, total: 0, fraction: 0, speed: 0 },
        }));

        const handle = downloadModel(model.repo, model.file, p => {
          setProgress(prev => ({ ...prev, [model.id]: p }));
        });
        handles.current[model.id] = handle;
        await handle.promise;
        handles.current[model.id] = undefined;
        await selectModel(model);
        await ensureModelLoaded(model);
      } catch (err) {
        handles.current[model.id] = undefined;
        cancelled.current.delete(model.id);
        const message = (err as Error).message;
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
    [sizes, freeSpace, refreshLocal, selectModel, ensureModelLoaded],
  );

  /** Stop a download that is already running. */
  const cancelDownload = useCallback((model: ModelEntry) => {
    cancelled.current.add(model.id);
    handles.current[model.id]?.cancel();
  }, []);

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
        notes: meta.hasChatTemplate
          ? 'Imported. Chat template detected.'
          : 'Imported. No chat template found — this may be a base model, ' +
            'which will not follow instructions well.',
      };

      await registerCustomModel(entry);
      await selectModel(entry);
      await ensureModelLoaded(entry);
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

  const uncensoredCount = visible.filter(m => m.uncensored).length;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <LargeTitle>Models</LargeTitle>

        <ListSection header="This device">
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
          />
        </ListSection>

        {onOpenDiscover ? (
          <ListSection>
            <ListRow
              title="Browse HuggingFace"
              detail="Find any GGUF model, including abliterated builds"
              icon="compass"
              onPress={onOpenDiscover}
            />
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
        ) : null}

        <ListSection header="Order">
          <View style={styles.sortWrap}>
            <SortChips value={sort} onChange={setSort} />
          </View>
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

        {sorted.map(model => {
          const size = sizes[model.id] ?? model.sizeBytes;
          const ramNeeded = Math.round(((size ?? 0) / (1024 * 1024)) * 1.5);
          const fits =
            device && ramNeeded ? ramNeeded <= device.usableRamMb : null;
          const isDownloaded = !!downloaded[model.id];
          const imported = isImportedModel(model);
          const isActive =
            selectedModel?.id === model.id && selectedModelReady;

          return (
            <View
              key={model.id}
              style={[
                styles.card,
                {
                  backgroundColor: isActive ? theme.surface : theme.surfaceSunken,
                  borderColor: isActive ? theme.ink : theme.border,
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
                  <View
                    style={[styles.badge, { backgroundColor: theme.accentWash }]}
                  >
                    <Text style={[styles.badgeText, { color: theme.inkSoft }]}>
                      VISION
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={[styles.cardMeta, { color: theme.inkFaint }]}>
                {model.params ? `${model.params} · ` : ''}
                {model.quant ? `${model.quant} · ` : ''}
                {model.family} · {model.license}
              </Text>

              {model.notes ? (
                <Text style={[styles.cardNotes, { color: theme.inkSoft }]}>
                  {model.notes}
                </Text>
              ) : null}

              <View style={styles.statsRow}>
                <Text style={[styles.stat, { color: theme.inkFaint }]}>
                  {isDownloaded ? '✓ downloaded' : formatBytes(size)}
                </Text>
                {ramNeeded > 0 ? (
                  <Text
                    style={[
                      styles.stat,
                      { color: fits === false ? theme.danger : theme.inkFaint },
                    ]}
                  >
                    ~{ramNeeded} MB RAM
                    {fits === false && device
                      ? ` (you have ~${device.usableRamMb} MB)`
                      : ''}
                  </Text>
                ) : null}
              </View>

              {fits === false ? (
                <Text style={[styles.warn, { color: theme.warning }]}>
                  ⚠ Likely too big for this device — Android may kill the app
                  while loading. Try a smaller quant.
                </Text>
              ) : null}

              {progress[model.id] ? (
                <View style={styles.progressWrap}>
                  <View
                    style={[styles.progressTrack, { backgroundColor: theme.border }]}
                  >
                    <View
                      style={[
                        styles.progressFill,
                        {
                          backgroundColor: theme.accent,
                          width: `${Math.round(
                            (progress[model.id].fraction ?? 0) * 100,
                          )}%`,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.progressText, { color: theme.inkFaint }]}>
                    {describeProgress(progress[model.id])}
                  </Text>
                </View>
              ) : null}

              <View style={styles.actions}>
                {progress[model.id] ? (
                  <>
                    <ActivityIndicator color={theme.ink} />
                    <Pressable
                      onPress={() => cancelDownload(model)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Cancel the download of ${model.name}`}
                    >
                      <Text style={[styles.deleteText, { color: theme.inkSoft }]}>
                        Cancel
                      </Text>
                    </Pressable>
                  </>
                ) : isDownloaded ? (
                  <Pressable
                    onPress={async () => {
                      await selectModel(model);
                      await ensureModelLoaded(model);
                    }}
                    style={[styles.button, { backgroundColor: theme.accentFill }]}
                  >
                    <Text style={[styles.buttonText, { color: theme.onAccent }]}>
                      {selectedModel?.id === model.id ? 'Loaded' : 'Load'}
                    </Text>
                  </Pressable>
                ) : imported ? (
                  // The file was imported and then removed from the
                  // device. There is nowhere to fetch it from, so all that
                  // is left is to delete the entry and import it again.
                  <Text style={[styles.missingText, { color: theme.inkFaint }]}>
                    File is missing
                  </Text>
                ) : (
                  <Pressable
                    onPress={() => handleDownload(model)}
                    style={[styles.button, { backgroundColor: theme.accentFill }]}
                  >
                    <Text style={[styles.buttonText, { color: theme.onAccent }]}>
                      Download
                    </Text>
                  </Pressable>
                )}

                {imported ? (
                  <Pressable
                    onPress={() => handleDelete(model)}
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
        })}

        <Text style={[styles.footnote, { color: theme.inkFaint }]}>
          Imported files are read directly: the app parses the GGUF header to
          show the real name, family and quantisation. Sizes for the built-in
          models come live from the HuggingFace Hub. Never bundle a GGUF in
          the APK — download it on first run instead.
        </Text>
      </ScrollView>
    </SafeAreaView>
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
  safe: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

  title: { marginBottom: spacing.md },

  deviceCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  deviceTitle: {
    fontSize: 10.5,
    letterSpacing: 1,
    fontWeight: '800',
    marginBottom: 4,
  },
  deviceLine: { lineHeight: 19 },

  checkbox: {
    width: 20,
    height: 20,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sortWrap: { padding: spacing.md, paddingBottom: spacing.md },


  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  cardName: { marginRight: spacing.sm, flexShrink: 1, fontWeight: '500' },
  badge: { borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2, marginRight: 4 },
  badgeText: { fontSize: 9.5, fontWeight: '600', letterSpacing: 0.4 },
  cardMeta: { fontSize: 12, marginTop: 4 },
  cardNotes: { fontSize: 12, lineHeight: 17, marginTop: 6 },

  statsRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
  stat: { fontSize: 11, marginRight: spacing.md, fontVariant: ['tabular-nums'] },

  warn: { fontSize: 11, marginTop: spacing.sm, lineHeight: 16 },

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
