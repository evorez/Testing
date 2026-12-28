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
import { formatBytes, glassPanel, radius, spacing, typography } from '../theme';
import { Icon } from './Icon';
import type { ModelEntry } from '../types';

/**
 * Model picker sheet.
 *
 * Only the models that are *on the device* are listed here: picking a model
 * you have to download first is a dead end. Everything else lives in the
 * Models tab, where it can be fetched.
 *
 * The layout is Atomic Chat's "Choose a Model" screen: a heading, a line
 * of explanation, and then one card per model. Each card carries a round
 * badge, the name, a line about the model, and its size on the right. The
 * selected card is the one with a border and a check.
 *
 * Uncensored builds are called out because that is the point of the app for
 * many people — it should be visible at a glance, not buried.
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
}: {
  visible: boolean;
  models: ModelEntry[];
  activeId?: string;
  /** Catalog ids of models already present on this device. */
  downloadedIds: string[];
  /** Ids of models that run on a provider rather than on the device. */
  cloudIds?: string[];
  /** Favourited catalogue ids — shown in their own first section. */
  favoriteIds?: string[];
  /** Pull-to-refresh the per-provider cloud catalogues. */
  onRefresh?: () => void;
  refreshing?: boolean;
  onSelect: (model: ModelEntry) => void;
  onClose: () => void;
  onBrowse?: () => void;
  onImport?: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const remote = cloudIds ?? [];
  const available = models.filter(
    m => downloadedIds.includes(m.id) || remote.includes(m.id),
  );
  const localCount = available.filter(m => !remote.includes(m.id)).length;
  const cloudCount = available.length - localCount;

  // Search (V2 section 10): by name, provider, exact model ID, repo.
  // The sheet is a long list on a real catalogue, so it is a
  // virtualized SectionList now — and the query resets every time
  // the sheet opens, so a stale filter never greets the next pick.
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (m: ModelEntry) =>
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.repo.toLowerCase().includes(q) ||
      (m.cloud?.modelId.toLowerCase().includes(q) ?? false) ||
      (m.cloud?.providerId.toLowerCase().includes(q) ?? false) ||
      (m.params ?? '').toLowerCase().includes(q) ||
      (m.quant ?? '').toLowerCase().includes(q);
    const filtered = available.filter(matches);
    const out: { title: string; data: ModelEntry[] }[] = [];
    const favIds = favoriteIds ?? [];
    const favs = filtered.filter(m => favIds.includes(m.id));
    const notFav = filtered.filter(m => !favIds.includes(m.id));
    if (favs.length) out.push({ title: 'Favorites', data: favs });
    const local = notFav.filter(m => !remote.includes(m.id));
    const cloud = notFav.filter(m => remote.includes(m.id));
    if (local.length) out.push({ title: 'On this device', data: local });
    if (cloud.length) out.push({ title: 'In the cloud', data: cloud });
    return out;
    // `available`/`remote` are rebuilt per render from props; the
    // memo keys on the inputs that actually change the result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models, downloadedIds, cloudIds, favoriteIds, query]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropFill} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            theme.glass
              ? glassPanel(theme, radius.xl)
              : { backgroundColor: theme.canvas },
            {
              paddingBottom: insets.bottom + spacing.lg,
            },
          ]}
        >
          <View style={styles.grabber}>
            <View style={[styles.grabberBar, { backgroundColor: theme.border }]} />
          </View>

          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.ink }, typography.largeTitle]}>
              Choose a model
            </Text>
            <Text style={[styles.subtitle, { color: theme.inkSoft }, typography.body]}>
              {available.length === 0
                ? 'Download one and it will show up here.'
                : cloudCount > 0
                  ? `${localCount} on this device${
                      cloudCount ? `, ${cloudCount} in the cloud` : ''
                    }.`
                  : 'These are the models already on this device.'}
            </Text>
            {available.length > 0 ? (
              <View
                style={[
                  styles.searchBox,
                  { borderColor: theme.border, backgroundColor: theme.surface },
                ]}
              >
                <Icon name="search" size={16} color={theme.inkSoft} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search by name, provider or model ID"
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
          </View>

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
              <Text
                style={[
                  styles.sectionHeader,
                  { color: theme.inkSoft },
                  typography.caption,
                ]}
              >
                {section.title}
              </Text>
            )}
            renderItem={({ item: model }) => (
              <ModelCard
                model={model}
                active={model.id === activeId}
                remote={remote.includes(model.id)}
                onPress={() => onSelect(model)}
              />
            )}
            ListEmptyComponent={
              available.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Text style={[styles.emptyTitle, { color: theme.ink }, typography.body]}>
                    No models on this device yet
                  </Text>
                  <Text style={[styles.emptyBody, { color: theme.inkSoft }]}>
                    Everything runs offline — nothing is sent anywhere.
                  </Text>
                </View>
              ) : (
                <View style={styles.emptyWrap}>
                  <Text style={[styles.emptyTitle, { color: theme.ink }, typography.body]}>
                    No models match “{query.trim()}”
                  </Text>
                  <Text style={[styles.emptyBody, { color: theme.inkSoft }]}>
                    Try a name, a provider, or the exact model ID.
                  </Text>
                </View>
              )
            }
            ListFooterComponent={
              <>
            

            {onBrowse ? (
              <Pressable
                onPress={onBrowse}
                style={[
                  styles.browseButton,
                  { borderColor: theme.border, backgroundColor: theme.surface },
                ]}
                accessibilityRole="button"
              >
                <Icon name="download" size={16} color={theme.inkSoft} />
                <Text style={[styles.browseText, { color: theme.inkSoft }]}>
                  Get more models
                </Text>
              </Pressable>
            ) : null}

            {onImport ? (
              <Pressable
                onPress={onImport}
                style={[
                  styles.browseButton,
                  { borderColor: theme.border, backgroundColor: theme.surface },
                ]}
                accessibilityRole="button"
              >
                <Icon name="plus" size={16} color={theme.inkSoft} />
                <Text style={[styles.browseText, { color: theme.inkSoft }]}>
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
  onPress,
}: {
  model: ModelEntry;
  active: boolean;
  /** True when the model runs on a provider rather than on the phone. */
  remote?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  const details = remote
    ? `Runs on ${model.cloud?.providerId ?? 'a provider'}`
    : [
        model.params,
        model.quant,
        model.notes,
        model.uncensored ? 'No refusals' : undefined,
        model.vision ? 'Vision' : undefined,
      ]
        .filter(Boolean)
        .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={model.name}
      accessibilityState={{ selected: active }}
      style={[
        styles.card,
        {
          backgroundColor: active ? theme.surface : theme.accentWash,
          borderColor: active ? theme.ink : 'transparent',
        },
      ]}
    >
      <View
        style={[
          styles.badge,
          remote
            ? { backgroundColor: theme.accentFill, borderColor: 'transparent' }
            : { borderColor: theme.borderStrong },
        ]}
      >
        <Icon
          name={remote ? 'cloud' : 'layers'}
          size={18}
          color={remote ? theme.onAccent : theme.inkSoft}
        />
      </View>

      <View style={styles.cardText}>
        <Text
          style={[styles.cardTitle, { color: theme.ink }, typography.headline]}
          numberOfLines={1}
        >
          {model.name}
        </Text>
        <Text
          style={[styles.cardDetails, { color: theme.inkSoft }]}
          numberOfLines={2}
        >
          {details}
        </Text>
      </View>

      {model.sizeBytes ? (
        <Text style={[styles.size, { color: theme.inkFaint }]}>
          · {formatBytes(model.sizeBytes)}
        </Text>
      ) : null}

      {active ? (
        <View style={[styles.check, { backgroundColor: theme.ink }]}>
          <Icon name="check" size={13} color={theme.onAccent} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  backdropFill: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    maxHeight: '86%',
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  grabber: { alignItems: 'center', paddingVertical: spacing.sm },
  grabberBar: { width: 36, height: 4, borderRadius: 2 },

  header: { marginBottom: spacing.lg },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    marginTop: spacing.md,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: spacing.sm },
  sectionHeader: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  title: { letterSpacing: -0.9 },
  subtitle: { marginTop: spacing.xs },

  scroll: { flexGrow: 0 },
  scrollContent: { paddingBottom: spacing.xl },

  emptyWrap: { paddingVertical: spacing.xl, paddingHorizontal: spacing.sm },
  emptyTitle: { fontWeight: '500', marginBottom: spacing.xs },
  emptyBody: { fontSize: 13.5, lineHeight: 20 },

  browseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
  },
  browseText: { fontSize: 14, fontWeight: '500' },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
    minHeight: 64,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { flex: 1, minWidth: 0 },
  cardTitle: {},
  cardDetails: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  size: { fontSize: 13, lineHeight: 18 },

  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
