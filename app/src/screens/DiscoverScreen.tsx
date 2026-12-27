import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { downloadModel } from '../llama/downloader';
import { Icon } from '../components/Icon';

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

        const handle = downloadModel(repo.id, chosen.path);
        await handle.promise;

        await selectModel(entry);
        await ensureModelLoaded(entry);

        Alert.alert(
          'Ready',
          `${entry.name} is downloaded and loaded.\n\n${formatBytes(chosen.size)} · ${
            entry.license
          }`,
        );
      } catch (err) {
        Alert.alert('Download failed', (err as Error).message);
      } finally {
        setDownloading(null);
      }
    },
    [selectModel, ensureModelLoaded],
  );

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
        <Text style={[styles.title, { color: theme.ink }, typography.display]}>
          Discover
        </Text>
        <Text style={[styles.subtitle, { color: theme.inkFaint }, typography.bodySm]}>
          Any GGUF model on HuggingFace — including abliterated builds.
        </Text>

        <View
          style={[
            styles.searchField,
            { backgroundColor: theme.surfaceSunken, borderColor: theme.border },
          ]}
        >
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
                style={[
                  styles.suggestion,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.suggestionText, { color: theme.inkSoft }]}>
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
          <Pressable
            onPress={() => downloadRepo(item.model)}
            disabled={downloading !== null}
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <Text
                style={[styles.cardTitle, { color: theme.ink }, typography.body]}
                numberOfLines={1}
              >
                {item.model.id}
              </Text>
              {item.uncensored ? (
                <View style={[styles.badge, { backgroundColor: theme.emberWash }]}>
                  <Text style={[styles.badgeText, { color: theme.ember }]}>
                    UNCENSORED
                  </Text>
                </View>
              ) : null}
            </View>

            <Text style={[styles.cardMeta, { color: theme.inkFaint }]}>
              {item.model.downloads
                ? `${formatBytes(item.model.downloads)} downloads · `
                : ''}
              {item.license ?? 'license unknown'}
            </Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  title: {},
  subtitle: { marginTop: 2, marginBottom: spacing.md },

  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    height: 44,
  },
  searchInput: { flex: 1, padding: 0, marginLeft: spacing.sm },

  suggestions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.md },
  suggestion: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
  },
  suggestionText: { fontSize: 12.5, fontWeight: '600' },

  error: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, fontSize: 13 },

  listContent: { padding: spacing.lg, paddingTop: spacing.md },
  empty: { textAlign: 'center', fontSize: 13.5, paddingTop: spacing.xl },

  card: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center' },
  cardTitle: { flex: 1, marginRight: spacing.sm },
  cardMeta: { fontSize: 11.5, marginTop: 4 },
  badge: {
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
});
