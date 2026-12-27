import React, { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '../../app/src/theme/ThemeProvider';
import { radius, spacing, typography } from '../../app/src/theme';
import { Icon } from '../../app/src/components/Icon';
import { DRIVE_ASSETS } from './drive';

/**
 * The Drive assets, as a gallery.
 *
 * Click an image to see it full size. The assets are the *Executing
 * Premium* design renders — they are here so they can be looked at and
 * reviewed, not because they are part of Evorez Ai.
 */
export function DriveGallery() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState<number | null>(null);

  const columns = width >= 1400 ? 4 : width >= 1000 ? 3 : width >= 700 ? 2 : 1;
  const cardWidth = (width - spacing.xl * 2 - (columns - 1) * spacing.md) / columns;

  if (open !== null) {
    const asset = DRIVE_ASSETS[open];
    return (
      <View style={[styles.lightbox, { backgroundColor: theme.canvas }]}>
        <View style={styles.lightboxBar}>
          <Pressable
            onPress={() => setOpen(null)}
            style={styles.lightboxButton}
            accessibilityRole="button"
            accessibilityLabel="Back to the gallery"
          >
            <Icon name="chevronRight" size={18} color={theme.ink} />
            <Text style={[styles.lightboxButtonText, { color: theme.ink }]}>
              All images
            </Text>
          </Pressable>
          <Text style={[styles.lightboxTitle, { color: theme.inkSoft }]}>
            {open + 1} / {DRIVE_ASSETS.length} · {asset.file}
          </Text>
          <View style={styles.lightboxButton} />
        </View>

        <ScrollView
          contentContainerStyle={styles.lightboxBody}
          showsVerticalScrollIndicator={false}
        >
          <Image
            source={{ uri: asset.src }}
            style={styles.lightboxImage}
            resizeMode="contain"
          />
          <Text style={[styles.assetTitle, { color: theme.ink }, typography.heading]}>
            {asset.title}
          </Text>
          <Text style={[styles.assetNote, { color: theme.inkSoft }, typography.bodySm]}>
            {asset.note}
          </Text>
        </ScrollView>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.canvas }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.heading, { color: theme.ink }, typography.display]}>
        Drive assets
      </Text>
      <Text style={[styles.lede, { color: theme.inkSoft }, typography.body]}>
        The {DRIVE_ASSETS.length} PNGs from the owner's Google Drive — the
        <Text style={{ fontWeight: '700' }}> Executing Premium </Text>
        design renders. They are a different Evorez Labs product, so they are
        deliberately not in the Evorez Ai APK; they live in
        <Text style={{ fontWeight: '700' }}> design/executing-premium/</Text>.
      </Text>

      <View style={styles.grid}>
        {DRIVE_ASSETS.map((asset, i) => (
          <Pressable
            key={asset.file}
            onPress={() => setOpen(i)}
            style={[
              styles.card,
              {
                width: cardWidth,
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Open ${asset.title}`}
          >
            <Image
              source={{ uri: asset.src }}
              style={[
                styles.thumb,
                { backgroundColor: theme.surfaceSunken },
              ]}
              resizeMode="contain"
            />
            <View style={styles.cardBody}>
              <Text
                style={[styles.assetTitle, { color: theme.ink }, typography.body]}
                numberOfLines={1}
              >
                {asset.title}
              </Text>
              <Text
                style={[styles.assetNote, { color: theme.inkFaint }, typography.caption]}
                numberOfLines={2}
              >
                {asset.note}
              </Text>
              <Text style={[styles.assetFile, { color: theme.inkFaint }]}>
                {asset.file}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: spacing.xl, paddingBottom: spacing.xxxl },
  heading: { marginBottom: spacing.xs },
  lede: { marginBottom: spacing.xl, maxWidth: 760, lineHeight: 24 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  card: {
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  thumb: { width: '100%', height: 300 },
  cardBody: { padding: spacing.md },
  assetTitle: { fontWeight: '600' },
  assetNote: { marginTop: 2 },
  assetFile: { fontSize: 10, marginTop: 6 },

  lightbox: { flex: 1 },
  lightboxBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  lightboxButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minWidth: 120,
  },
  lightboxButtonText: { fontSize: 14, fontWeight: '600' },
  lightboxTitle: { fontSize: 12.5 },
  lightboxBody: { padding: spacing.xl, alignItems: 'center' },
  lightboxImage: {
    width: '100%',
    height: 620,
    marginBottom: spacing.lg,
  },
});
