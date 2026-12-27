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
import type { ModelEntry } from '../types';

/**
 * Model picker sheet.
 *
 * Shows what's on the device, and what could be downloaded. Uncensored
 * builds are called out because that's the whole point of the app for many
 * people — it should be visible at a glance, not buried.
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

  const stock = models.filter(m => !m.uncensored);
  const uncensored = models.filter(m => m.uncensored);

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
            <Text style={[styles.title, { color: theme.ink }, typography.title]}>
              Models
            </Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Text style={[styles.close, { color: theme.inkFaint }]}>Done</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {onBrowse ? (
              <Pressable
                onPress={onBrowse}
                style={[
                  styles.browseButton,
                  { borderColor: theme.accentBorder, backgroundColor: theme.accentWash },
                ]}
              >
                <Text style={[styles.browseText, { color: theme.accent }]}>
                  Browse HuggingFace for any GGUF →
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
              >
                <Text style={[styles.browseText, { color: theme.inkSoft }]}>
                  Import a .gguf from this device
                </Text>
              </Pressable>
            ) : null}

            {uncensored.length ? (
              <>
                <Text style={[styles.section, { color: theme.ember }]}>
                  UNCENSORED
                </Text>
                {uncensored.map(model => (
                  <ModelRow
                    key={model.id}
                    model={model}
                    active={model.id === activeId}
                    downloaded={downloadedIds.includes(model.id)}
                    onPress={() => onSelect(model)}
                  />
                ))}
              </>
            ) : null}

            <Text style={[styles.section, { color: theme.inkFaint }]}>
              STANDARD
            </Text>
            {stock.map(model => (
              <ModelRow
                key={model.id}
                model={model}
                active={model.id === activeId}
                downloaded={downloadedIds.includes(model.id)}
                onPress={() => onSelect(model)}
              />
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function ModelRow({
  model,
  active,
  downloaded,
  onPress,
}: {
  model: ModelEntry;
  active: boolean;
  downloaded: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.row,
        {
          backgroundColor: active ? theme.accentWash : theme.surface,
          borderColor: active ? theme.accentBorder : theme.border,
        },
      ]}
    >
      <View style={styles.rowText}>
        <View style={styles.rowTitleLine}>
          <Text
            style={[styles.rowTitle, { color: theme.ink }, typography.body]}
            numberOfLines={1}
          >
            {model.name}
          </Text>
          {downloaded ? (
            <View
              style={[styles.loadedDot, { backgroundColor: theme.success }]}
            />
          ) : (
            <Text style={[styles.notDownloaded, { color: theme.inkFaint }]}>
              download
            </Text>
          )}
        </View>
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

  browseButton: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  browseText: { fontSize: 14, fontWeight: '700' },

  section: {
    fontSize: 10.5,
    letterSpacing: 1,
    fontWeight: '800',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  rowText: { flex: 1, marginRight: spacing.sm },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center' },
  rowTitle: { flexShrink: 1 },
  loadedDot: { width: 7, height: 7, borderRadius: 4, marginLeft: spacing.sm },
  notDownloaded: { fontSize: 10.5, marginLeft: spacing.sm },
  rowMeta: { fontSize: 11.5, marginTop: 2 },

  emberBadge: {
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  emberText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
});
