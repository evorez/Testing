import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { ModelEntry } from '../types';
import { colors, estimateRamMb, formatBytes, radius, spacing } from '../theme';

export function ModelCard({
  model,
  downloaded,
  downloading,
  progress,
  fits,
  usableRamMb,
  active,
  onPress,
  onDelete,
}: {
  model: ModelEntry;
  downloaded: boolean;
  downloading?: boolean;
  progress?: number;
  /** null = unknown size yet. */
  fits: boolean | null;
  usableRamMb?: number;
  active?: boolean;
  onPress: () => void;
  onDelete?: () => void;
}) {
  const ramNeeded = estimateRamMb(model.sizeBytes);

  return (
    <View style={[styles.card, active && styles.cardActive]}>
      <Pressable onPress={onPress} style={styles.main} disabled={downloading}>
        <View style={styles.headerRow}>
          <Text style={styles.name} numberOfLines={1}>
            {model.name}
          </Text>
          {model.uncensored ? (
            <View style={styles.badgeUncensored}>
              <Text style={styles.badgeUncensoredText}>UNCENSORED</Text>
            </View>
          ) : null}
          {model.vision ? (
            <View style={styles.badgeVision}>
              <Text style={styles.badgeVisionText}>VISION</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.meta}>
          {model.params} · {model.quant} · {model.family} · {model.license}
        </Text>

        {model.notes ? <Text style={styles.notes}>{model.notes}</Text> : null}

        <View style={styles.statsRow}>
          <Text style={styles.stat}>
            {downloaded ? '✓ downloaded' : formatBytes(model.sizeBytes)}
          </Text>
          {ramNeeded > 0 ? (
            <Text style={[styles.stat, fits === false && styles.statDanger]}>
              ~{ramNeeded} MB RAM
              {fits === false && usableRamMb
                ? ` (you have ~${usableRamMb} MB)`
                : ''}
            </Text>
          ) : null}
          {model.multilingual ? <Text style={styles.stat}>multilingual</Text> : null}
        </View>

        {downloading ? (
          <View style={styles.progressWrap}>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.round((progress ?? 0) * 100)}%` },
                ]}
              />
            </View>
            <Text style={styles.progressText}>
              {Math.round((progress ?? 0) * 100)}%
            </Text>
          </View>
        ) : null}

        {fits === false ? (
          <Text style={styles.warn}>
            ⚠ Likely too big for this device — Android may kill the app while
            loading. Try a smaller quant.
          </Text>
        ) : null}
      </Pressable>

      <View style={styles.actions}>
        {downloading ? (
          <ActivityIndicator color={colors.accent} />
        ) : downloaded ? (
          <Pressable onPress={onPress} style={styles.loadButton}>
            <Text style={styles.loadButtonText}>
              {active ? 'Loaded' : 'Load'}
            </Text>
          </Pressable>
        ) : (
          <Pressable onPress={onPress} style={styles.downloadButton}>
            <Text style={styles.downloadButtonText}>Download</Text>
          </Pressable>
        )}
        {downloaded && onDelete ? (
          <Pressable onPress={onDelete} style={styles.deleteButton}>
            <Text style={styles.deleteButtonText}>Delete</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  main: { paddingRight: spacing.sm },

  headerRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  name: { color: colors.text, fontSize: 16, fontWeight: '700', marginRight: spacing.sm },

  badgeUncensored: {
    backgroundColor: colors.uncensoredSoft,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginRight: spacing.xs,
  },
  badgeUncensoredText: {
    color: colors.uncensored,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  badgeVision: {
    backgroundColor: 'rgba(75, 163, 255, 0.14)',
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeVisionText: {
    color: colors.info,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },

  meta: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  notes: { color: colors.textFaint, fontSize: 12, marginTop: 6, lineHeight: 17 },

  statsRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
  stat: {
    color: colors.textFaint,
    fontSize: 11,
    marginRight: spacing.md,
    fontVariant: ['tabular-nums'],
  },
  statDanger: { color: colors.danger },

  warn: { color: colors.warning, fontSize: 11, marginTop: spacing.sm, lineHeight: 16 },

  progressWrap: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  progressTrack: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: colors.accent },
  progressText: {
    color: colors.textDim,
    fontSize: 11,
    marginLeft: spacing.sm,
    fontVariant: ['tabular-nums'],
  },

  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  loadButton: {
    backgroundColor: colors.accent,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  loadButtonText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  downloadButton: {
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  downloadButtonText: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  deleteButton: { paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  deleteButtonText: { color: colors.danger, fontSize: 12, fontWeight: '600' },
});
