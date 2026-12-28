import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme';
import { BrandTile } from './BrandMark';

/** The quiet, centred empty state above the composer. */
export function ChatIntro({ style }: { style?: object }) {
  const theme = useTheme();

  return (
    <View style={[styles.wrap, style]}>
      <BrandTile
        size={84}
        background={theme.surfaceSunken}
        color={theme.ink}
        style={styles.mark}
      />
      <Text style={[styles.title, { color: theme.ink }, typography.display]}>
        What can I help with?
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
  },
  mark: { marginBottom: spacing.xl },
  title: {
    textAlign: 'center',
    maxWidth: 360,
  },
});
