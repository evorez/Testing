import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { glassPanel, radius, spacing, typography } from '../theme';
import { Icon } from './Icon';
import { CLOUD_PROVIDERS } from '../llama/cloud/providers';
import {
  MODEL_FILTERS,
  filterModelCatalogue,
  type ModelFilter,
} from '../llama/modelFilters';
import type { ModelEntry } from '../types';

type PickerTab = 'local' | 'cloud';
export type ModelSelectionScope = 'this-reply' | 'new-chat' | 'pin';
type PickerSection = {
  title: string;
  data: ModelEntry[];
  error?: string;
};

/**
 * The model sheet is intentionally small and visual: Local and Cloud are
 * two destinations, not two differently-labelled lists of the same data.
 * Downloaded models live under Local; provider models live under Cloud.
 */
export function ModelPickerSheet({
  visible,
  models,
  activeId,
  downloadedIds,
  cloudIds,
  favoriteIds,
  pinnedIds = [],
  recentIds = [],
  onRefresh,
  refreshing,
  onSelect,
  onClose,
  onBrowse,
  onImport,
  cloudErrors,
  mentionMode = false,
  initialQuery = '',
}: {
  visible: boolean;
  models: ModelEntry[];
  activeId?: string;
  downloadedIds: string[];
  cloudIds?: string[];
  favoriteIds?: string[];
  pinnedIds?: string[];
  recentIds?: string[];
  onRefresh?: () => void;
  refreshing?: boolean;
  onSelect: (model: ModelEntry, scope?: ModelSelectionScope) => void;
  onClose: () => void;
  onBrowse?: () => void;
  onImport?: () => void;
  cloudErrors?: Record<string, string>;
  /** @model mode combines local and cloud results without scope controls. */
  mentionMode?: boolean;
  /** The temporary query typed after @ in the composer. */
  initialQuery?: string;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<PickerTab>('local');
  const [query, setQuery] = useState('');
  const [modelFilter, setModelFilter] = useState<ModelFilter>('all');
  const [selectionScope, setSelectionScope] =
    useState<ModelSelectionScope>('this-reply');

  useEffect(() => {
    if (visible) {
      setQuery(mentionMode ? initialQuery : '');
      setTab('local');
      setSelectionScope('this-reply');
    }
  }, [visible, mentionMode, initialQuery]);

  const remote = useMemo(
    () => cloudIds ?? models.filter(m => !!m.cloud).map(m => m.id),
    [cloudIds, models],
  );
  const local = useMemo(
    () =>
      models.filter(
        m =>
          !remote.includes(m.id) &&
          (mentionMode ||
            downloadedIds.includes(m.id) ||
            m.id === activeId ||
            (favoriteIds ?? []).includes(m.id) ||
            pinnedIds.includes(m.id) ||
            recentIds.includes(m.id)),
      ),
    [
      models,
      downloadedIds,
      remote,
      activeId,
      favoriteIds,
      pinnedIds,
      recentIds,
      mentionMode,
    ],
  );
  const cloud = useMemo(
    () => models.filter(m => remote.includes(m.id)),
    [models, remote],
  );

  const filteredLocal = useMemo(
    () =>
      filterModelCatalogue(local, {
        query,
        filter: modelFilter,
        downloadedIds,
      }),
    [local, query, modelFilter, downloadedIds],
  );
  const filteredCloud = useMemo(
    () =>
      filterModelCatalogue(cloud, {
        query,
        filter: modelFilter,
        downloadedIds,
      }),
    [cloud, query, modelFilter, downloadedIds],
  );

  const sections = useMemo<PickerSection[]>(() => {
    const groups = new Map<string, ModelEntry[]>();
    for (const model of filteredCloud) {
      const provider = model.cloud?.providerId ?? 'Cloud';
      groups.set(provider, [...(groups.get(provider) ?? []), model]);
    }
    const providerIds = new Set([
      ...groups.keys(),
      ...Object.keys(cloudErrors ?? {}),
    ]);
    const cloudSections = [...providerIds].map(provider => ({
      title: CLOUD_PROVIDERS.find(p => p.id === provider)?.name ?? provider,
      data: groups.get(provider) ?? [],
      error: cloudErrors?.[provider],
    }));

    if (mentionMode) {
      return [
        ...(filteredLocal.length
          ? [{ title: 'Local models', data: filteredLocal }]
          : []),
        ...cloudSections,
      ];
    }

    if (tab === 'local') {
      const favouriteIds = favoriteIds ?? [];
      const favourites = filteredLocal.filter(model => favouriteIds.includes(model.id));
      const current = filteredLocal.filter(model => model.id === activeId);
      const pinned = filteredLocal.filter(model => pinnedIds.includes(model.id));
      const recent = filteredLocal.filter(model => recentIds.includes(model.id));
      const grouped = new Set([
        ...favourites.map(model => model.id),
        ...current.map(model => model.id),
        ...pinned.map(model => model.id),
        ...recent.map(model => model.id),
      ]);
      const rest = filteredLocal.filter(model => !grouped.has(model.id));
      return [
        ...(current.length ? [{ title: 'Current', data: current }] : []),
        ...(pinned.length ? [{ title: 'Pinned', data: pinned }] : []),
        ...(recent.length ? [{ title: 'Recents', data: recent }] : []),
        ...(favourites.length ? [{ title: 'Favorites', data: favourites }] : []),
        ...(rest.length ? [{ title: 'DOWNLOADED', data: rest }] : []),
      ];
    }

    return cloudSections;
  }, [
    tab,
    mentionMode,
    filteredLocal,
    filteredCloud,
    cloudErrors,
    favoriteIds,
    activeId,
    pinnedIds,
    recentIds,
  ]);

  const sheetColor = theme.mode === 'dark' ? '#1C1C1E' : theme.canvas;
  const cardColor = theme.mode === 'dark' ? '#2C2C2E' : theme.surfaceSunken;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior="padding"
        keyboardVerticalOffset={insets.top}
      >
        <Pressable style={styles.backdropFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            theme.glass ? glassPanel(theme, radius.xxl) : null,
            { backgroundColor: sheetColor, paddingBottom: insets.bottom + spacing.md },
          ]}
        >
          <View style={styles.grabber}>
            <View style={[styles.grabberBar, { backgroundColor: theme.inkFaint }]} />
          </View>

          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.ink }]}>
              {mentionMode ? 'Choose a model' : 'Model'}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close model picker"
              style={styles.close}
            >
              <Icon name="close" size={22} color={theme.inkSoft} />
            </Pressable>
          </View>

          {!mentionMode ? (
            <View style={[styles.segment, { backgroundColor: theme.surfaceSunken }]}>
              {(['local', 'cloud'] as PickerTab[]).map(key => {
              const selected = tab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setTab(key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={key === 'local' ? 'Local models' : 'Cloud models'}
                  style={[
                    styles.segmentItem,
                    selected && { backgroundColor: theme.mode === 'dark' ? '#48484A' : '#FFFFFF' },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: selected ? theme.ink : theme.inkSoft },
                      selected && styles.segmentTextSelected,
                    ]}
                  >
                    {key === 'local' ? 'Local' : 'Cloud'}
                  </Text>
                </Pressable>
              );
              })}
            </View>
          ) : null}

          {!mentionMode ? (
            <View style={styles.scopeRow} accessibilityLabel="Model selection scope">
            {([
              ['this-reply', 'This reply only'],
              ['new-chat', 'New chats'],
              ['pin', 'Pin'],
            ] as const).map(([scope, label]) => (
              <Pressable
                key={scope}
                onPress={() => setSelectionScope(scope)}
                accessibilityRole="button"
                accessibilityLabel={`Model scope: ${label}`}
                accessibilityState={{ selected: selectionScope === scope }}
                style={[
                  styles.scopeChip,
                  {
                    backgroundColor: selectionScope === scope ? theme.accentWash : theme.surfaceSunken,
                    borderColor: selectionScope === scope ? theme.accentBorder : theme.border,
                  },
                ]}
              >
                <Text style={[styles.scopeText, { color: selectionScope === scope ? theme.accent : theme.inkSoft }]}>
                  {label}
                </Text>
              </Pressable>
              ))}
            </View>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
            keyboardShouldPersistTaps="handled"
          >
            {MODEL_FILTERS.map(filter => {
              const selected = modelFilter === filter.id;
              return (
                <Pressable
                  key={filter.id}
                  onPress={() => setModelFilter(filter.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Model filter: ${filter.label}`}
                  accessibilityState={{ selected }}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: selected ? theme.accentWash : theme.surfaceSunken,
                      borderColor: selected ? theme.accentBorder : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      { color: selected ? theme.accent : theme.inkSoft },
                    ]}
                  >
                    {filter.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {(local.length > 0 || cloud.length > 0) ? (
            <View style={[styles.searchBox, { backgroundColor: theme.surfaceSunken }]}>
              <Icon name="search" size={16} color={theme.inkFaint} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search models"
                placeholderTextColor={theme.inkFaint}
                accessibilityLabel="Search models"
                autoFocus={mentionMode}
                autoCorrect={false}
                autoCapitalize="none"
                style={[styles.searchInput, { color: theme.ink }]}
              />
              {query ? (
                <Pressable
                  onPress={() => setQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear model search"
                  hitSlop={8}
                >
                  <Icon name="close" size={15} color={theme.inkSoft} />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <SectionList
            sections={sections}
            keyExtractor={model => model.id}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            stickySectionHeadersEnabled={false}
            keyboardShouldPersistTaps="handled"
            onRefresh={onRefresh}
            refreshing={refreshing}
            renderSectionHeader={({ section }) => (
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: theme.inkSoft }]}>
                  {section.title}
                </Text>
                {section.error ? (
                  <Text style={[styles.sectionError, { color: theme.inkSoft }]}>
                    {section.error}
                  </Text>
                ) : null}
              </View>
            )}
            renderItem={({ item: model }) => (
              <ModelCard
                model={model}
                active={model.id === activeId}
                remote={remote.includes(model.id)}
                cardColor={cardColor}
                showAvailability={mentionMode}
                available={
                  remote.includes(model.id) ||
                  downloadedIds.includes(model.id) ||
                  model.id === activeId
                }
                onPress={() => onSelect(model, selectionScope)}
              />
            )}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: theme.inkSoft }]}>
                {query.trim()
                  ? `No models match “${query.trim()}”`
                  : mentionMode
                    ? 'No models available'
                    : tab === 'local'
                      ? 'No downloaded models'
                      : 'No cloud models'}
              </Text>
            }
            ListFooterComponent={
              <>
                {onBrowse ? (
                  <Pressable
                    onPress={onBrowse}
                    style={[styles.browseButton, { backgroundColor: theme.surfaceSunken }]}
                    accessibilityRole="button"
                    accessibilityLabel="Browse models"
                  >
                    <Text style={[styles.browseText, { color: theme.ink }]}>
                      Browse models
                    </Text>
                  </Pressable>
                ) : null}
                {onImport ? (
                  <Pressable
                    onPress={onImport}
                    style={[styles.browseButton, { backgroundColor: theme.surfaceSunken }]}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.browseText, { color: theme.ink }]}>
                      Import a .gguf from this device
                    </Text>
                  </Pressable>
                ) : null}
              </>
            }
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ModelCard({
  model,
  active,
  remote,
  cardColor,
  showAvailability = false,
  available = true,
  onPress,
}: {
  model: ModelEntry;
  active: boolean;
  remote: boolean;
  cardColor: string;
  showAvailability?: boolean;
  available?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const badges = remote
    ? [model.cloud?.providerId ?? 'Cloud']
    : ['GGUF', model.quant].filter(Boolean);
  if (model.vision) badges.push('Vision');
  if (model.thinking) badges.push('Thinking');
  if (model.tools) badges.push('Tools');

  return (
    <Pressable
      onPress={available ? onPress : undefined}
      disabled={!available}
      accessibilityRole="button"
      accessibilityLabel={`${model.name}${available ? '' : ', not downloaded'}`}
      accessibilityState={{ selected: active, disabled: !available }}
      style={[
        styles.card,
        {
          backgroundColor: cardColor,
          borderColor: active ? theme.ink : 'transparent',
        },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={[styles.badge, { borderColor: theme.borderStrong }]}>
          <Icon name={remote ? 'cloud' : 'layers'} size={20} color={theme.ink} />
        </View>
        <Text style={[styles.cardTitle, { color: theme.ink }, typography.headline]} numberOfLines={1}>
          {model.name}
        </Text>
        {active ? <Icon name="check" size={16} color={theme.ink} /> : null}
      </View>
      <View style={styles.badges}>
        {badges.map(badge => (
          <View key={badge} style={[styles.tag, { borderColor: theme.borderStrong }]}>
            <Text style={[styles.tagText, { color: theme.inkSoft }]}>{badge}</Text>
          </View>
        ))}
      </View>
      {showAvailability ? (
        <Text style={[styles.availability, { color: available ? theme.inkSoft : theme.warning }]}>
          {remote
            ? `Cloud · ${model.cloud?.providerId ?? 'provider'}`
            : available
              ? 'Downloaded and ready'
              : 'Not downloaded — browse Models to get it'}
        </Text>
      ) : null}
      {model.notes ? (
        <Text style={[styles.notes, { color: theme.inkSoft }]} numberOfLines={3}>
          {model.notes}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  backdropFill: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    maxHeight: '86%',
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  grabber: { alignItems: 'center', paddingVertical: spacing.sm },
  grabberBar: { width: 42, height: 5, borderRadius: 3 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  title: { fontSize: 28, fontWeight: '600', letterSpacing: -0.5 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', borderRadius: radius.md, padding: 3, minHeight: 44 },
  segmentItem: { flex: 1, minHeight: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 15 },
  segmentTextSelected: { fontWeight: '600' },
  scopeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  scopeChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  scopeText: { ...typography.caption, fontWeight: '600' },
  filterRow: { gap: spacing.xs, paddingVertical: spacing.xs },
  filterChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  filterText: { ...typography.caption, fontWeight: '600' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 40, marginTop: spacing.md },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: spacing.sm },
  scroll: { flexGrow: 0 },
  scrollContent: { paddingBottom: spacing.md },
  sectionHeader: { paddingTop: spacing.lg, paddingBottom: spacing.sm },
  sectionTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase' },
  sectionError: { fontSize: 13, lineHeight: 18, marginTop: spacing.xs },
  empty: { paddingVertical: spacing.xl, textAlign: 'center', fontSize: 15 },
  browseButton: { borderRadius: radius.md, paddingVertical: spacing.md, marginTop: spacing.md, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  browseText: { fontSize: 16, fontWeight: '500' },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.md, marginBottom: spacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badge: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { flex: 1, fontSize: 17 },
  badges: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, marginLeft: 50 },
  tag: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  tagText: { fontSize: 12, fontWeight: '600' },
  availability: { fontSize: 12, lineHeight: 17, marginTop: spacing.sm, marginLeft: 50 },
  notes: { fontSize: 14, lineHeight: 20, marginTop: spacing.md },
});
