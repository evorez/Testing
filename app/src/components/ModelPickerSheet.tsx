import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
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
import type { ModelEntry } from '../types';

type PickerTab = 'local' | 'cloud';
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
  onRefresh,
  refreshing,
  onSelect,
  onClose,
  onBrowse,
  onImport,
  cloudErrors,
}: {
  visible: boolean;
  models: ModelEntry[];
  activeId?: string;
  downloadedIds: string[];
  cloudIds?: string[];
  favoriteIds?: string[];
  onRefresh?: () => void;
  refreshing?: boolean;
  onSelect: (model: ModelEntry) => void;
  onClose: () => void;
  onBrowse?: () => void;
  onImport?: () => void;
  cloudErrors?: Record<string, string>;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<PickerTab>('local');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) {
      setQuery('');
      setTab('local');
    }
  }, [visible]);

  const remote = useMemo(
    () => cloudIds ?? models.filter(m => !!m.cloud).map(m => m.id),
    [cloudIds, models],
  );
  const local = useMemo(
    () => models.filter(m => downloadedIds.includes(m.id) && !remote.includes(m.id)),
    [models, downloadedIds, remote],
  );
  const cloud = useMemo(
    () => models.filter(m => remote.includes(m.id)),
    [models, remote],
  );

  const matches = (model: ModelEntry) => {
    const q = query.trim().toLowerCase();
    return (
      !q ||
      model.name.toLowerCase().includes(q) ||
      model.repo.toLowerCase().includes(q) ||
      (model.cloud?.modelId.toLowerCase().includes(q) ?? false) ||
      (model.cloud?.providerId.toLowerCase().includes(q) ?? false) ||
      (model.params ?? '').toLowerCase().includes(q) ||
      (model.quant ?? '').toLowerCase().includes(q)
    );
  };

  const sections = useMemo<PickerSection[]>(() => {
    if (tab === 'local') {
      const data = local.filter(matches);
      const favouriteIds = favoriteIds ?? [];
      const favourites = data.filter(model => favouriteIds.includes(model.id));
      const rest = data.filter(model => !favouriteIds.includes(model.id));
      return [
        ...(favourites.length ? [{ title: 'Favorites', data: favourites }] : []),
        ...(rest.length ? [{ title: 'DOWNLOADED', data: rest }] : []),
      ];
    }

    const groups = new Map<string, ModelEntry[]>();
    for (const model of cloud.filter(matches)) {
      const provider = model.cloud?.providerId ?? 'Cloud';
      groups.set(provider, [...(groups.get(provider) ?? []), model]);
    }
    const providerIds = new Set([
      ...groups.keys(),
      ...Object.keys(cloudErrors ?? {}),
    ]);
    return [...providerIds].map(provider => ({
      title: CLOUD_PROVIDERS.find(p => p.id === provider)?.name ?? provider,
      data: groups.get(provider) ?? [],
      error: cloudErrors?.[provider],
    }));
    // matches reads query; the other inputs are the catalogue itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, local, cloud, query, cloudErrors, favoriteIds]);

  const sheetColor = theme.mode === 'dark' ? '#1C1C1E' : theme.canvas;
  const cardColor = theme.mode === 'dark' ? '#2C2C2E' : theme.surfaceSunken;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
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
              Model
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

          {(local.length > 0 || cloud.length > 0) ? (
            <View style={[styles.searchBox, { backgroundColor: theme.surfaceSunken }]}>
              <Icon name="search" size={16} color={theme.inkFaint} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search models"
                placeholderTextColor={theme.inkFaint}
                accessibilityLabel="Search models"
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
                onPress={() => onSelect(model)}
              />
            )}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: theme.inkSoft }]}>
                {query.trim()
                  ? `No models match “${query.trim()}”`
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
      </View>
    </Modal>
  );
}

function ModelCard({
  model,
  active,
  remote,
  cardColor,
  onPress,
}: {
  model: ModelEntry;
  active: boolean;
  remote: boolean;
  cardColor: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const badges = remote
    ? [model.cloud?.providerId ?? 'Cloud']
    : ['GGUF', model.quant].filter(Boolean);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={model.name}
      accessibilityState={{ selected: active }}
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
  notes: { fontSize: 14, lineHeight: 20, marginTop: spacing.md },
});
