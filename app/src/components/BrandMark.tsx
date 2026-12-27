import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

/**
 * The Evorez Ai mark.
 *
 * An eight-pointed spark: four rounded bars crossing at the centre.
 * Atomic Chat's home page leads with a mark of the same family, so the
 * layout ports across, but this one is drawn here rather than taken
 * from anywhere — the shape is a generic spark, and the app's own
 * identity should not be a copy of another product's.
 *
 * It is built from plain views for the same reason the icons are: the
 * obvious way to draw this is `react-native-svg`, and that is a native
 * dependency this repository cannot build an APK to prove.
 */
export function BrandMark({
  size = 48,
  color,
  style,
}: {
  size?: number;
  color: string;
  style?: ViewStyle;
}) {
  // The bars reach nearly to the edge of the box and are a little under
  // a fifth of it thick, which is the proportion that reads as a spark
  // rather than as a grid.
  const length = size * 0.88;
  const thickness = size * 0.18;

  return (
    <View
      style={[{ width: size, height: size }, styles.box, style]}
      accessibilityRole="image"
      accessibilityLabel="Evorez Ai"
    >
      {[0, 90, 45, 135].map(degrees => (
        <View
          key={degrees}
          style={{
            position: 'absolute',
            width: length,
            height: thickness,
            borderRadius: thickness / 2,
            backgroundColor: color,
            transform: [{ rotate: `${degrees}deg` }],
          }}
        />
      ))}
    </View>
  );
}

/**
 * The mark on a filled tile, the way an app puts its logo in a corner.
 *
 * Atomic Chat draws its brand as a black rounded square with the mark
 * cut out of it; this is the same idea with Evorez Ai's ink.
 */
export function BrandTile({
  size = 28,
  background,
  color,
  style,
}: {
  size?: number;
  background: string;
  color: string;
  style?: ViewStyle;
}) {
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size * 0.28,
          backgroundColor: background,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <BrandMark size={size * 0.72} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
