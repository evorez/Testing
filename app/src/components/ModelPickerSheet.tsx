import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';
import { Icon } from './Icon';
import type { ModelEntry } from '../types';

/**
 * Model picker sheet.
 *
 * Only the models that are *on the device* are listed here: picking a model
 * you have to download first is a dead end. Everything else lives in the
 * Models tab, where it can be fetched.
 *
 * Uncensored builds are called out because that is the point of the app for
 * many people — it should be visible at a glance, not buried.
 */
export function ModelPickerSheet({
  visible,
  models,
  activeId,
  downloadedIds,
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
  onSelect: (model: ModelEntry) => void;
  onClose: () => void;
  onBrowse?: () => void;
  onImport?: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const available = models.filter(m => downloadedIds.includes(m.id));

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
            {
              backgroundColor: theme.canvas,
              paddingBottom: insets.bottom + spacing.lg,
            },
          ]}
        >
          <View style={styles.grabber}>
            <View style={[styles.grabberBar, { backgroundColor: theme.border }]} />
          </View>

          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.ink }, typography.headline]}>
              Your models
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Done"
            >
              <Text style={[styles.close, { color: theme.accent }]}>Done</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {available.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Text style={[styles.emptyTitle, { color: theme.ink }, typography.body]}>
                  No models on this device yet
                </Text>
                <Text style={[styles.emptyBody, { color: theme.inkSoft }]}>
                  Download a model and it will show up here. Everything runs
                  offline — nothing is sent anywhere.
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.rowCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {available.map((model, index) => (
                  <ModelRow
                    key={model.id}
                    model={model}
                    active={model.id === activeId}
                    onPress={() => onSelect(model)}
                    last={index === available.length - 1}
                  />
                ))}
              </View>
            )}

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
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function ModelRow({
  model,
  active,
  onPress,
  last,
}: {
  model: ModelEntry;
  active: boolean;
  onPress: () => void;
  /** The last row of the group has no separator under it. */
  last?: boolean;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={model.name}
      accessibilityState={{ selected: active }}
      style={[
        styles.row,
        {
          backgroundColor: active ? theme.accentWash : theme.surface,
        },
        !last && styles.rowSeparator,
      ]}
    >
      <View style={styles.rowText}>
        <Text
          style={[styles.rowTitle, { color: theme.ink }, typography.body]}
          numberOfLines={1}
        >
          {model.name}
        </Text>
        <Text style={[styles.rowMeta, { color: theme.inkFaint }]} numberOfLines={1}>
          {model.params ? `${model.params} · ` : ''}
          {model.quant ? `${model.quant} · ` : ''}
          {model.family}
        </Text>
      </View>
      {model.uncensored ? (
        <View style={[styles.emberBadge, { backgroundColor: theme.emberWash }]}>
          <Text style={[styles.emberText, { color: theme.ember }]}>FREE</Text>
        </View>
      ) : null}
      {active ? <Icon name="check" size={16} color={theme.accent} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  backdropFill: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    maxHeight: '82%',
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  rowCard: {
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  grabber: { alignItems: 'center', paddingVertical: spacing.sm },
  grabberBar: { width: 36, height: 4, borderRadius: 2 },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  title: {},
  close: { fontSize: 15, fontWeight: '600', paddingHorizontal: spacing.sm },

  scroll: { flexGrow: 0 },
  scrollContent: { paddingBottom: spacing.xl },

  emptyWrap: { paddingVertical: spacing.xl, paddingHorizontal: spacing.sm },
  emptyTitle: { fontWeight: '600', marginBottom: spacing.xs },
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

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  rowSeparator: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(60, 60, 67, 0.18)',
  },
  rowText: { flex: 1 },
  rowTitle: { flexShrink: 1 },
  rowMeta: { fontSize: 13, marginTop: 2 },

  emberBadge: {
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  emberText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
});
