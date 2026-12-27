import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { pick, keepLocalCopy } from '@react-native-documents/picker';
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
import { ModelCard } from '../components/ModelCard';
import { useApp } from '../store/AppContext';
import { colors, estimateRamMb, formatBytes, radius, spacing } from '../theme';
import type { ModelEntry } from '../types';

export function ModelsScreen() {
  const {
    device,
    selectedModel,
    selectModel,
    ensureModelLoaded,
    selectedModelReady,
  } = useApp();

  const [sizes, setSizes] = useState<Record<string, number>>({});
  const [downloaded, setDownloaded] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<Record<string, DownloadProgress>>({});
  const [diskUsage, setDiskUsage] = useState(0);
  const [freeSpace, setFreeSpace] = useState<number | undefined>();
  const [showUncensored, setShowUncensored] = useState(true);

  // Refresh local state
  const refreshLocal = useCallback(async () => {
    const RNFS = require('react-native-fs').default;
    const next: Record<string, boolean> = {};
    for (const m of CATALOG) {
      next[m.id] = await RNFS.exists(localPathFor(m.repo, m.file));
    }
    setDownloaded(next);
    setDiskUsage(await modelsDiskUsage());
    setFreeSpace(await freeDiskBytes());
  }, []);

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
          // Offline or repo missing — the card will just show "—" for size.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(
    () =>
      showUncensored
        ? CATALOG
        : CATALOG.filter(m => !m.uncensored),
    [showUncensored],
  );

  const handleDownload = useCallback(
    async (model: ModelEntry) => {
      const size = sizes[model.id];
      if (freeSpace && size && freeSpace < size * 1.2) {
        Alert.alert(
          'Not enough storage',
          `This model needs ~${formatBytes(size)} but only ` +
            `${formatBytes(freeSpace)} is free.`,
        );
        return;
      }

      try {
        const handle = downloadModel(model.repo, model.file, p => {
          setProgress(prev => ({ ...prev, [model.id]: p }));
        });
        await handle.promise;
      } catch (err) {
        Alert.alert('Download failed', (err as Error).message);
      } finally {
        setProgress(prev => {
          const next = { ...prev };
          delete next[model.id];
          return next;
        });
        refreshLocal();
      }
    },
    [sizes, freeSpace, refreshLocal],
  );

  const handleImport = useCallback(async () => {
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

      await importModelFile(copy.localUri, file.name ?? 'model.gguf');
      await refreshLocal();
      Alert.alert(
        'Imported',
        'The file is in your models folder. Load it from the "Imported models" list.',
      );
    } catch (err) {
      if ((err as any)?.code === 'OPERATION_CANCELED') return;
      Alert.alert('Import failed', (err as Error).message);
    }
  }, [refreshLocal]);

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
              await refreshLocal();
            },
          },
        ],
      );
    },
    [refreshLocal],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Models</Text>

        <View style={styles.deviceCard}>
          <Text style={styles.deviceTitle}>This device</Text>
          <Text style={styles.deviceLine}>
            {device
              ? `${(device.totalRamMb / 1024).toFixed(1)} GB RAM · ` +
                `${device.cores} cores` +
                (device.soc ? ` · ${device.soc}` : '')
              : 'Detecting…'}
          </Text>
          <Text style={styles.deviceLine}>
            ~{device ? formatBytes(device.usableRamMb * 1024 * 1024) : '—'} usable
            for the model · {formatBytes(diskUsage)} used by models
            {freeSpace ? ` · ${formatBytes(freeSpace)} free on disk` : ''}
          </Text>
        </View>

        <Pressable
          style={styles.toggleRow}
          onPress={() => setShowUncensored(s => !s)}
        >
          <View
            style={[
              styles.checkbox,
              showUncensored && styles.checkboxOn,
            ]}
          />
          <Text style={styles.toggleText}>
            Show uncensored (abliterated) builds
          </Text>
        </Pressable>

        <Text style={styles.note}>
          Sizes come straight from the HuggingFace Hub. Everything downloads
          once and then works fully offline. Uncensored builds are abliterated
          — legal for personal use; check the licence before redistributing.
        </Text>

        {visible.map(model => {
          const size = sizes[model.id];
          const ramNeeded = estimateRamMb(size);
          const fits =
            device && ramNeeded ? ramNeeded <= device.usableRamMb : null;
          return (
            <ModelCard
              key={model.id}
              model={{ ...model, sizeBytes: size }}
              downloaded={!!downloaded[model.id]}
              downloading={!!progress[model.id]}
              progress={progress[model.id]?.fraction ?? 0}
              fits={fits}
              usableRamMb={device?.usableRamMb}
              active={
                selectedModel?.id === model.id && selectedModelReady
              }
              onPress={() => {
                if (downloaded[model.id]) {
                  selectModel(model);
                  ensureModelLoaded(model);
                } else {
                  handleDownload(model);
                }
              }}
              onDelete={() => handleDelete(model)}
            />
          );
        })}

        <Pressable style={styles.importButton} onPress={handleImport}>
          <Text style={styles.importText}>Import a .gguf from this device</Text>
        </Pressable>

        <Text style={styles.footnote}>
          Tip: never bundle a GGUF inside the APK — download it on first run
          instead. Stores reject oversized binaries, and it keeps your APK small.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: spacing.md,
  },

  deviceCard: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  deviceTitle: {
    color: colors.textDim,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: 'uppercase',
    fontWeight: '700',
    marginBottom: 4,
  },
  deviceLine: { color: colors.text, fontSize: 13, lineHeight: 20 },

  toggleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  checkboxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  toggleText: { color: colors.text, fontSize: 13, flex: 1 },

  note: {
    color: colors.textFaint,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: spacing.lg,
  },

  importButton: {
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  importText: { color: colors.accent, fontWeight: '700', fontSize: 14 },

  footnote: {
    color: colors.textFaint,
    fontSize: 11,
    lineHeight: 16,
    marginTop: spacing.lg,
  },
});
