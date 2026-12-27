import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

/**
 * Icons.
 *
 * The UI/UX guidance is explicit that emoji are not icons — they render
 * differently on every device and cannot be tinted. Adding `react-native-svg`
 * would be the usual answer, but that is a *native* dependency, and this
 * repository cannot build an APK locally to prove it still compiles.
 *
 * So the icons are drawn from plain views. Each one is a small composition of
 * rounded bars, rings and triangles, scaled from a single `size` so they line
 * up with each other at any size.
 */

export type IconName =
  | 'menu'
  | 'search'
  | 'send'
  | 'pencil'
  | 'chat'
  | 'layers'
  | 'sliders'
  | 'compass'
  | 'plus'
  | 'chevronDown'
  | 'chevronRight'
  | 'close'
  | 'check'
  | 'trash'
  | 'download'
  | 'stop'
  | 'refresh';

export function Icon({
  name,
  size = 20,
  color,
  style,
}: {
  name: IconName;
  size?: number;
  color: string;
  style?: ViewStyle;
}) {
  const t = Math.max(1.5, Math.round(size * 0.09 * 10) / 10);

  switch (name) {
    case 'refresh': {
      // A three-quarter ring with the top-right quarter left open, and an
      // arrowhead over the opening: the universal "go round again" mark.
      const ring = size * 0.76;
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: ring,
              height: ring,
              borderRadius: ring / 2,
              borderWidth: t,
              borderColor: color,
              borderTopColor: 'transparent',
              transform: [{ rotate: '-40deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.04,
              right: size * 0.04,
              width: 0,
              height: 0,
              borderLeftWidth: t * 1.5,
              borderRightWidth: t * 1.5,
              borderBottomWidth: t * 2.8,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderBottomColor: color,
            }}
          />
        </View>
      );
    }

    case 'menu':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          {[0, 1, 2].map(i => (
            <View
              key={i}
              style={{
                width: size,
                height: t,
                borderRadius: t,
                backgroundColor: color,
                marginBottom: i === 2 ? 0 : size * 0.22,
              }}
            />
          ))}
        </View>
      );

    case 'search': {
      const ring = size * 0.66;
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: ring,
              height: ring,
              borderRadius: ring / 2,
              borderWidth: t,
              borderColor: color,
              position: 'absolute',
              top: 0,
              left: 0,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.34,
              height: t,
              borderRadius: t,
              backgroundColor: color,
              right: 0,
              bottom: size * 0.12,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );
    }

    case 'send':
      // An arrow pointing right, the way Atomic Chat draws its send
      // control: a shaft with a chevron head, rather than a solid
      // triangle.
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              left: size * 0.08,
              width: size * 0.5,
              height: t,
              borderRadius: t / 2,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: size * 0.46,
              width: size * 0.32,
              height: t,
              borderRadius: t / 2,
              backgroundColor: color,
              transform: [{ rotate: '-45deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: size * 0.46,
              width: size * 0.32,
              height: t,
              borderRadius: t / 2,
              backgroundColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );

    case 'pencil':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: t * 2,
              height: size * 0.66,
              borderRadius: t,
              backgroundColor: color,
              top: size * 0.08,
              left: size * 0.44,
              transform: [{ rotate: '45deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: 0,
              height: 0,
              borderLeftWidth: size * 0.1,
              borderRightWidth: size * 0.1,
              borderTopWidth: size * 0.16,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderTopColor: color,
              bottom: size * 0.04,
              left: size * 0.24,
              transform: [{ rotate: '-45deg' }],
            }}
          />
        </View>
      );

    case 'chat':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: size * 0.86,
              height: size * 0.66,
              borderRadius: size * 0.18,
              borderWidth: t,
              borderColor: color,
              position: 'absolute',
              top: size * 0.04,
              left: size * 0.07,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: 0,
              height: 0,
              borderLeftWidth: size * 0.11,
              borderRightWidth: size * 0.11,
              borderTopWidth: size * 0.16,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderTopColor: color,
              bottom: size * 0.1,
              left: size * 0.16,
              transform: [{ rotate: '180deg' }],
            }}
          />
        </View>
      );

    case 'layers':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          {[0, 1, 2].map(i => (
            <View
              key={i}
              style={{
                position: 'absolute',
                width: size * (i === 2 ? 0.6 : 1),
                height: t,
                borderRadius: t,
                backgroundColor: color,
                top: size * (0.2 + i * 0.28),
                left: 0,
              }}
            />
          ))}
        </View>
      );

    case 'sliders':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          {[0, 1, 2].map(i => {
            const knob = [0.62, 0.3, 0.72][i];
            return (
              <React.Fragment key={i}>
                <View
                  style={{
                    position: 'absolute',
                    width: size,
                    height: t,
                    borderRadius: t,
                    backgroundColor: color,
                    top: size * (0.22 + i * 0.28),
                    left: 0,
                  }}
                />
                <View
                  style={{
                    position: 'absolute',
                    width: t * 2.2,
                    height: t * 2.2,
                    borderRadius: t * 1.1,
                    backgroundColor: color,
                    top: size * (0.22 + i * 0.28) - t * 0.6,
                    left: size * knob - t * 1.1,
                  }}
                />
              </React.Fragment>
            );
          })}
        </View>
      );

    case 'compass':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: size * 0.9,
              height: size * 0.9,
              borderRadius: size * 0.45,
              borderWidth: t,
              borderColor: color,
              position: 'absolute',
              top: size * 0.05,
              left: size * 0.05,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.26,
              height: size * 0.26,
              backgroundColor: color,
              top: size * 0.37,
              left: size * 0.37,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );

    case 'plus':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: size,
              height: t,
              borderRadius: t,
              backgroundColor: color,
              top: (size - t) / 2,
              left: 0,
            }}
          />
          <View
            style={{
              position: 'absolute',
              height: size,
              width: t,
              borderRadius: t,
              backgroundColor: color,
              left: (size - t) / 2,
              top: 0,
            }}
          />
        </View>
      );

    case 'chevronDown':
    case 'chevronRight': {
      const w = size * 0.42;
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: w,
              height: w,
              borderRightWidth: t,
              borderBottomWidth: t,
              borderColor: color,
              transform: [
                { rotate: name === 'chevronDown' ? '45deg' : '-45deg' },
              ],
              position: 'absolute',
              top: name === 'chevronDown' ? size * 0.3 : size * 0.22,
              left: name === 'chevronDown' ? size * 0.29 : size * 0.3,
            }}
          />
        </View>
      );
    }

    case 'close':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: size,
              height: t,
              borderRadius: t,
              backgroundColor: color,
              top: (size - t) / 2,
              left: 0,
              transform: [{ rotate: '45deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size,
              height: t,
              borderRadius: t,
              backgroundColor: color,
              top: (size - t) / 2,
              left: 0,
              transform: [{ rotate: '-45deg' }],
            }}
          />
        </View>
      );

    case 'check':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: size * 0.42,
              height: t,
              borderRadius: t,
              backgroundColor: color,
              left: size * 0.08,
              top: size * 0.54,
              transform: [{ rotate: '45deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.68,
              height: t,
              borderRadius: t,
              backgroundColor: color,
              left: size * 0.3,
              top: size * 0.42,
              transform: [{ rotate: '-50deg' }],
            }}
          />
        </View>
      );

    case 'trash':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: size * 0.68,
              height: t,
              borderRadius: t,
              backgroundColor: color,
              top: size * 0.2,
              left: size * 0.16,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.5,
              height: size * 0.58,
              borderWidth: t,
              borderColor: color,
              borderTopWidth: 0,
              borderBottomLeftRadius: t,
              borderBottomRightRadius: t,
              top: size * 0.3,
              left: size * 0.25,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.34,
              height: t,
              borderRadius: t,
              backgroundColor: color,
              top: size * 0.12,
              left: size * 0.33,
            }}
          />
        </View>
      );

    case 'download':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: t,
              height: size * 0.5,
              borderRadius: t,
              backgroundColor: color,
              top: size * 0.08,
              left: (size - t) / 2,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.36,
              height: size * 0.36,
              borderRightWidth: t,
              borderBottomWidth: t,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
              top: size * 0.32,
              left: size * 0.32,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.8,
              height: t,
              borderRadius: t,
              backgroundColor: color,
              bottom: size * 0.1,
              left: size * 0.1,
            }}
          />
        </View>
      );

    case 'stop':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: size * 0.5,
              height: size * 0.5,
              borderRadius: t,
              backgroundColor: color,
            }}
          />
        </View>
      );

    default:
      return null;
  }
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
