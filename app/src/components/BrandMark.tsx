import React from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';

const evorezLogo = require('../assets/evorez-logo.png');

/**
 * The supplied Evorez Ai logo.
 *
 * The logo has its own silver and red colours, so the legacy `color` prop is
 * retained for callers but is intentionally not used to tint the image.
 */
export function BrandMark({
  size = 48,
  style,
}: {
  size?: number;
  color: string;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={evorezLogo}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel="Evorez Ai"
    />
  );
}

/** The Evorez Ai logo on a filled tile. */
export function BrandTile({
  size = 28,
  background,
  style,
}: {
  size?: number;
  background: string;
  color: string;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={evorezLogo}
      style={[
        {
          width: size,
          height: size,
          borderRadius: size * 0.32,
          backgroundColor: background,
        },
        style,
      ]}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel="Evorez Ai"
    />
  );
}
