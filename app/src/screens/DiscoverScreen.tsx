import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  findMmprojFile,
  isUncensoredRepo,
  licenseOf,
  listRepoFiles,
  pickPhoneFriendlyFiles,
  searchModels,
  type HfModel,
} from '../llama/hf';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { useApp } from '../store/AppContext';
import { formatBytes } from '../theme';
import type { ModelEntry } from '../types';
import {
  downloadModel,
  type DownloadHandle,
  type DownloadProgress,
} from '../llama/downloader';
import { Icon } from '../components/Icon';
import { LargeTitle } from '../components/NavBar';
import { ListRow } from '../components/ListSection';

const SUGGESTIONS = [
  'abliterated GGUF',
  'uncensored GGUF',
  'heretic GGUF',
  'Qwen3 GGUF',
  'Gemma GGUF',
  'Mistral GGUF',
];

/**
 * Discover — search HuggingFace for *any* GGUF model.
 *
 * The bundled catalog is a convenience, not a limit. Anything on the Hub
 * with a GGUF build can be downloaded and run here, including abliterated
 * builds from publishers we've never heard of.
 */
export function DiscoverScreen() {
  const theme = useTheme();
  const { selectModel, ensureModelLoaded } = useApp();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<HfModel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  /** How far the download has got, so the row can say so. */
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  /** The running download, so it can be stopped. */
  const handleRef = useRef<DownloadHandle | null>(null);

  const runSearch = useCallback(async (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const found = await searchModels(trimmed, { limit: 40 });
      setResults(found);
    } catch (err) {
      setError((err as Error).message);
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Debounce so typing doesn't fire a request per keystroke.
    const handle = setTimeout(() => runSearch(query), 450);
    return () => clearTimeout(handle);
  }, [query, runSearch]);

  const downloadRepo = useCallback(
    async (repo: HfModel) => {
      setDownloading(repo.id);
      try {
        const files = await listRepoFiles(repo.id);
        const candidates = pickPhoneFriendlyFiles(files);
        if (!candidates.length) {
          Alert.alert(
            'No usable GGUF',
            `"${repo.id}" doesn't contain a phone-friendly GGUF build.`,
          );
          return;
        }

        // Take the smallest recommended quant so the download is quick.
        const chosen = candidates[0];
        const mmproj = findMmprojFile(files);

        const entry: ModelEntry = {
          id: `${repo.id}@${chosen.path}`,
          name: repo.id.split('/').pop()!.replace(/-GGUF$/i, ''),
          repo: repo.id,
          file: chosen.path,
          params: '',
          quant: /q4_k_m/i.test(chosen.path)
            ? 'Q4_K_M'
            : /iq4_xs/i.test(chosen.path)
            ? 'IQ4_XS'
            : 'GGUF',
          family: 'Custom',
          license: licenseOf(repo) ?? 'unknown',
          uncensored: isUncensoredRepo(repo),
          sizeBytes: chosen.size,
          ...(mmproj ? { companionFile: mmproj.path, vision: true } : {}),
        };

        const handle = downloadModel(repo.id, chosen.path, p => {
          setProgress(p);
        });
        handleRef.current = handle;
        await handle.promise;
        handleRef.current = null;

        await selectModel(entry);
        await ensureModelLoaded(entry);

        Alert.alert(
          'Ready',
          `${entry.name} is downloaded and loaded.\n\n${formatBytes(chosen.size)} · ${
            entry.license
          }`,
        );
      } catch (err) {
        handleRef.current = null;
        const message = (err as Error).message;
        Alert.alert(
          message === 'Download cancelled' ? 'Download cancelled' : 'Download failed',
          message === 'Download cancelled'
            ? 'The download was stopped. Nothing was saved.'
            : message,
        );
      } finally {
        setDownloading(null);
        setProgress(null);
      }
    },
    [selectModel, ensureModelLoaded],
  );

  /** Stop the download that is running. */
  const cancelDownload = useCallback(() => {
    handleRef.current?.cancel();
  }, []);

  const rendered = useMemo(
    () =>
      results.map(model => ({
        model,
        uncensored: isUncensoredRepo(model),
        license: licenseOf(model),
      })),
    [results],
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <View style={styles.header}>
        <LargeTitle>Discover</LargeTitle>
        <Text style={[styles.subtitle, { color: theme.inkFaint }, typography.subhead]}>
          Any GGUF model on HuggingFace — including abliterated builds.
        </Text>

        <View style={[styles.searchField, { backgroundColor: theme.surfaceSunken }]}>
          <Icon name="search" size={17} color={theme.inkFaint} />
          <TextInput
            style={[styles.searchInput, { color: theme.ink }, typography.body]}
            value={query}
            onChangeText={setQuery}
            placeholder="Search models…"
            placeholderTextColor={theme.inkFaint}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {loading ? (
            <ActivityIndicator size="small" color={theme.inkFaint} />
          ) : query ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Icon name="close" size={15} color={theme.inkFaint} />
            </Pressable>
          ) : null}
        </View>

        {!query ? (
          <View style={styles.suggestions}>
            {SUGGESTIONS.map(suggestion => (
              <Pressable
                key={suggestion}
                onPress={() => setQuery(suggestion)}
                // 32pt of chip, 48dp of target.
                hitSlop={{ top: 8, bottom: 8 }}
                style={[
                  styles.suggestion,
                  { backgroundColor: theme.accentWash },
                ]}
              >
                <Text style={[styles.suggestionText, { color: theme.accent }]}>
                  {suggestion}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      {error ? (
        <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>
      ) : null}

      <FlatList
        data={rendered}
        keyExtractor={item => item.model.id}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          query && !loading ? (
            <Text style={[styles.empty, { color: theme.inkFaint }]}>
              No models matched “{query}”.
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <View style={[styles.resultGroup, { backgroundColor: theme.surface }]}>
            <ListRow
              title={item.model.id}
              detail={`${
                item.model.downloads
                  ? `${formatBytes(item.model.downloads)} downloads · `
                  : ''
              }${item.license ?? 'license unknown'}`}
              accessory={
                downloading === item.model.id ? (
                  <View style={styles.progressCell}>
                    <ActivityIndicator size="small" color={theme.ink} />
                    {progress ? (
                      <Text style={[styles.progressText, { color: theme.inkFaint }]}>
                        {describeProgress(progress)}
                      </Text>
                    ) : null}
                    <Pressable
                      onPress={cancelDownload}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Cancel the download of ${item.model.id}`}
                    >
                      <Text style={[styles.cancelText, { color: theme.inkSoft }]}>
                        Cancel
                      </Text>
                    </Pressable>
                  </View>
                ) : item.uncensored ? (
                  <View style={[styles.badge, { backgroundColor: theme.emberWash }]}>
                    <Text style={[styles.badgeText, { color: theme.ember }]}>
                      UNCENSORED
                    </Text>
                  </View>
                ) : undefined
              }
              onPress={() => downloadRepo(item.model)}
              last
            />
          </View>
        )}
      />
    </SafeAreaView>
  );
}

/**
 * What the progress line says while a model is downloading: how much has
 * come down, how big the file is, and how fast it is arriving.
 */
function describeProgress(p: DownloadProgress): string {
  const done = formatBytes(p.received);
  if (p.total > 0) {
    const percent = Math.round(p.fraction * 100);
    const speed = p.speed > 0 ? ` · ${formatBytes(p.speed)}/s` : '';
    return `${percent}% · ${done} of ${formatBytes(p.total)}${speed}`;
  }
  const speed = p.speed > 0 ? ` · ${formatBytes(p.speed)}/s` : '';
  return `${done}${speed}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  title: {},
  subtitle: { marginTop: 2, marginBottom: spacing.md },

  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 36,
    marginBottom: spacing.md,
  },

  searchInput: { flex: 1, padding: 0, marginLeft: spacing.sm },

  suggestions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.md },
  suggestion: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
    minHeight: 32,
    justifyContent: 'center',
  },
  suggestionText: { fontSize: 13, fontWeight: '500' },

  error: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, fontSize: 13 },

  listContent: { padding: spacing.lg, paddingTop: spacing.sm },
  empty: { textAlign: 'center', fontSize: 13.5, paddingTop: spacing.xl },

  resultGroup: {
    backgroundColor: 'transparent',
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  resultsCard: {
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  badge: {
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 9.5, fontWeight: '600', letterSpacing: 0.4 },

  progressCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  progressText: { fontSize: 11.5, lineHeight: 16 },
  cancelText: { fontSize: 12, fontWeight: '500' },
});
