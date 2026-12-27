import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  deleteModel,
  downloadModel,
  freeDiskBytes,
  importModelFile,
  localPathFor,
  modelsDiskUsage,
  type DownloadProgress,
} from '../llama/downloader';
import {
  familyFromArchitecture,
  formatParams,
  readGgufMetadata,
} from '../llama/gguf';
import { MODEL_SORTS, sortModels, type ModelSort } from '../llama/sort';
import { Icon } from '../components/Icon';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import type { ModelEntry } from '../types';

/** Grows a small chip's touch target to 48dp without changing its size. */
const TOUCH_SLOP = { top: 8, bottom: 8, left: 4, right: 4 };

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

  const refreshLocal = useCallback(async () => {
    const next: Record<string, boolean> = {};
    for (const m of [...customModels, ...CATALOG]) {
      next[m.id] = await fs.exists(localPathFor(m.repo, m.file));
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
      const size = sizes[model.id];
      if (freeSpace && size && freeSpace < size * 1.2) {
        Alert.alert(
          'Not enough storage',
          `This model needs about ${formatBytes(size)} but only ` +
            `${formatBytes(freeSpace)} is free.`,
        );
        return;
      }

      try {
        const handle = downloadModel(model.repo, model.file, p => {
          setProgress(prev => ({ ...prev, [model.id]: p }));
        });
        await handle.promise;
        await selectModel(model);
        await ensureModelLoaded(model);
      } catch (err) {
        Alert.alert('Download failed', (err as Error).message);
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
              await deleteModel(model.repo, model.file);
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
        <Text style={[styles.title, { color: theme.ink }, typography.display]}>
          Models
        </Text>

        <View
          style={[
            styles.deviceCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.deviceTitle, { color: theme.inkFaint }]}>
            THIS DEVICE
          </Text>
          <Text style={[styles.deviceLine, { color: theme.ink }, typography.bodySm]}>
            {device
              ? `${(device.totalRamMb / 1024).toFixed(1)} GB RAM · ` +
                `${device.cores} cores` +
                (device.soc ? ` · ${device.soc}` : '')
              : 'Detecting…'}
          </Text>
          <Text style={[styles.deviceLine, { color: theme.inkSoft }, typography.bodySm]}>
            {device ? formatBytes(device.usableRamMb * 1024 * 1024) : '—'} usable
            for the model · {formatBytes(diskUsage)} used
            {freeSpace ? ` · ${formatBytes(freeSpace)} free` : ''}
          </Text>
        </View>

        {onOpenDiscover ? (
          <Pressable
            onPress={onOpenDiscover}
            style={[
              styles.discoverButton,
              { backgroundColor: theme.accentWash, borderColor: theme.accentBorder },
            ]}
          >
            <Text style={[styles.discoverText, { color: theme.accent }]}>
              Browse HuggingFace for any GGUF →
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          style={styles.toggleRow}
          onPress={() => setShowUncensored(s => !s)}
        >
          <View
            style={[
              styles.checkbox,
              {
                borderColor: showUncensored ? theme.accent : theme.borderStrong,
                backgroundColor: showUncensored ? theme.accent : 'transparent',
              },
            ]}
          >
            {showUncensored ? (
              <Icon name="check" size={11} color="#FFFFFF" />
            ) : null}
          </View>
          <Text style={[styles.toggleText, { color: theme.ink }, typography.bodySm]}>
            Show uncensored builds ({uncensoredCount})
          </Text>
        </Pressable>

        <View style={styles.sortRow}>
          <Text style={[styles.sortLabel, { color: theme.inkFaint }]}>
            SORT
          </Text>
          {MODEL_SORTS.map(option => {
            const active = option.key === sort;
            return (
              <Pressable
                key={option.key}
                onPress={() => setSort(option.key)}
                style={[
                  styles.sortChip,
                  {
                    backgroundColor: active ? theme.accentWash : 'transparent',
                    borderColor: active ? theme.accentBorder : theme.border,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                hitSlop={TOUCH_SLOP}
              >
                <Text
                  style={[
                    styles.sortChipText,
                    { color: active ? theme.accent : theme.inkSoft },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {sorted.map(model => {
          const size = sizes[model.id] ?? model.sizeBytes;
          const ramNeeded = Math.round(((size ?? 0) / (1024 * 1024)) * 1.5);
          const fits =
            device && ramNeeded ? ramNeeded <= device.usableRamMb : null;
          const isDownloaded = !!downloaded[model.id];

          return (
            <View
              key={model.id}
              style={[
                styles.card,
                {
                  backgroundColor: theme.surface,
                  borderColor:
                    selectedModel?.id === model.id && selectedModelReady
                      ? theme.accentBorder
                      : theme.border,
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
                    <Text style={[styles.badgeText, { color: theme.accent }]}>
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
                    {Math.round((progress[model.id].fraction ?? 0) * 100)}%
                  </Text>
                </View>
              ) : null}

              <View style={styles.actions}>
                {progress[model.id] ? (
                  <ActivityIndicator color={theme.accent} />
                ) : isDownloaded ? (
                  <Pressable
                    onPress={async () => {
                      await selectModel(model);
                      await ensureModelLoaded(model);
                    }}
                    style={[styles.button, { backgroundColor: theme.accent }]}
                  >
                    <Text style={[styles.buttonText, { color: theme.onAccent }]}>
                      {selectedModel?.id === model.id ? 'Loaded' : 'Load'}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => handleDownload(model)}
                    style={[
                      styles.button,
                      { borderColor: theme.accentBorder },
                    ]}
                  >
                    <Text style={[styles.buttonText, { color: theme.accent }]}>
                      Download
                    </Text>
                  </Pressable>
                )}

                {isDownloaded && model.id.startsWith('local:') ? (
                  <Pressable onPress={() => handleDelete(model)} hitSlop={8}>
                    <Text style={[styles.deleteText, { color: theme.danger }]}>
                      Delete
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}

        <Pressable
          style={[styles.importButton, { borderColor: theme.border }]}
          onPress={handleImport}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color={theme.accent} />
          ) : (
            <Text style={[styles.importText, { color: theme.inkSoft }]}>
              Import a .gguf from this device
            </Text>
          )}
        </Pressable>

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

  discoverButton: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  discoverText: { fontSize: 14, fontWeight: '700' },

  toggleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#8E8C86',
    marginRight: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleText: { flex: 1 },

  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  sortLabel: {
    fontSize: 10.5,
    letterSpacing: 1,
    fontWeight: '800',
    marginRight: spacing.xs,
  },
  sortChip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    // 44dp tall so the chip is an easy target.
    paddingVertical: 12,
    justifyContent: 'center',
  },
  sortChipText: { fontSize: 12.5, fontWeight: '600' },

  card: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  cardName: { marginRight: spacing.sm, flexShrink: 1 },
  badge: { borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2, marginRight: 4 },
  badgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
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
    borderRadius: radius.sm,
    borderWidth: 1,
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  buttonText: { fontWeight: '700', fontSize: 13 },
  deleteText: { fontSize: 12, fontWeight: '600' },

  importButton: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  importText: { fontSize: 14, fontWeight: '600' },

  footnote: { fontSize: 11, lineHeight: 16, marginTop: spacing.lg },
});
