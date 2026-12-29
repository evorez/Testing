import React from 'react';
import {
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import evorezLogo from '../assets/evorez-logo.png';

/**
 * The supplied Evorez Ai logo on the requested black circular tile.
 * The raster asset keeps its original proportions and colours; the tile is
 * deliberately circular rather than the old rounded-square treatment.
 */
export function BrandMark({
  size = 48,
  color,
  style,
}: {
  size?: number;
  color: string;
  style?: StyleProp<ViewStyle>;
}) {
  return <BrandTile size={size} color={color} style={style} />;
}

/** The Evorez Ai logo on a filled black circle. */
export function BrandTile({
  size = 28,
  style,
}: {
  size?: number;
  /** Retained for callers from the previous tile API; branding is black. */
  background?: string;
  color: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2 },
        style,
      ]}
    >
      <Image
        source={evorezLogo}
        style={{ width: size * 0.82, height: size * 0.82 }}
        resizeMode="contain"
        accessibilityRole="image"
        accessibilityLabel="Evorez Ai"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
});
