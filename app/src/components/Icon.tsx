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
  | 'more'
  | 'pin'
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
  | 'refresh'
  | 'cloud'
  | 'chevronLeft'
  | 'key'
  | 'bolt'
  | 'person'
  | 'shield'
  | 'cpu'
  | 'sparkle'
  | 'heart'
  | 'mic'
  | 'speaker'
  | 'image'
  | 'camera'
  | 'reply'
  | 'bell'
  | 'mail'
  | 'document'
  | 'share'
  | 'star'
  | 'x';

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

    case 'cloud': {
      // A cloud: a filled disc with a flat bottom, which is the mark
      // every platform uses for "synced" or "remote".
      const w = size * 0.86;
      const h = size * 0.58;
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              top: size * 0.18,
              width: w,
              height: h,
              borderTopLeftRadius: h,
              borderTopRightRadius: h,
              borderBottomLeftRadius: h * 0.5,
              borderBottomRightRadius: h * 0.5,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.08,
              left: size * 0.26,
              width: size * 0.44,
              height: size * 0.44,
              borderRadius: size * 0.22,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.2,
              left: size * 0.1,
              width: size * 0.26,
              height: size * 0.26,
              borderRadius: size * 0.13,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.24,
              right: size * 0.1,
              width: size * 0.26,
              height: size * 0.26,
              borderRadius: size * 0.13,
              backgroundColor: color,
            }}
          />
        </View>
      );
    }

    case 'chevronLeft': {
      // Reuse the known-good right chevron; hand-positioned left bars
      // rendered as a forward arrow on Android.
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <Icon
            name="chevronRight"
            size={size}
            color={color}
            style={{ transform: [{ rotate: '180deg' }] }}
          />
        </View>
      );
    }

    case 'key': {
      // A key: a ring with a shaft and two teeth.
      const ring = size * 0.42;
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              top: size * 0.12,
              left: size * 0.1,
              width: ring,
              height: ring,
              borderRadius: ring / 2,
              borderWidth: t * 1.3,
              borderColor: color,
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.45,
              left: size * 0.44,
              width: size * 0.46,
              height: t * 1.4,
              borderRadius: t,
              backgroundColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.62,
              right: size * 0.06,
              width: t * 1.4,
              height: t * 2.4,
              borderRadius: t,
              backgroundColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );
    }

    case 'bolt': {
      // A lightning bolt, cut out of a rectangle.
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: size * 0.42,
              height: size * 0.86,
              backgroundColor: color,
              transform: [{ skewX: '18deg' }],
            }}
          />
        </View>
      );
    }

    case 'person': {
      // A head over shoulders.
      const head = size * 0.36;
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              top: size * 0.08,
              width: head,
              height: head,
              borderRadius: head / 2,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              position: 'absolute',
              bottom: size * 0.08,
              width: size * 0.68,
              height: size * 0.36,
              borderTopLeftRadius: size * 0.34,
              borderTopRightRadius: size * 0.34,
              backgroundColor: color,
            }}
          />
        </View>
      );
    }

    case 'shield': {
      // A shield: a square with a rounded top and a point at the bottom.
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: size * 0.66,
              height: size * 0.82,
              borderTopLeftRadius: size * 0.12,
              borderTopRightRadius: size * 0.12,
              borderBottomLeftRadius: size * 0.33,
              borderBottomRightRadius: size * 0.33,
              backgroundColor: color,
            }}
          />
        </View>
      );
    }

    case 'cpu': {
      // A chip: a square with pins on each side.
      const core = size * 0.52;
      const pin = t * 1.2;
      return (
        <View
          style={[styles.box, { width: size, height: size }, style]}
        >
          <View
            style={{
              width: core,
              height: core,
              borderRadius: size * 0.08,
              borderWidth: t * 1.3,
              borderColor: color,
            }}
          />
          {[0.24, 0.46].map(p => (
            <React.Fragment key={`v${p}`}>
              <View
                style={{
                  position: 'absolute',
                  top: size * p,
                  left: 0,
                  width: pin,
                  height: pin,
                  backgroundColor: color,
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  top: size * p,
                  right: 0,
                  width: pin,
                  height: pin,
                  backgroundColor: color,
                }}
              />
            </React.Fragment>
          ))}
          {[0.24, 0.46].map(p => (
            <React.Fragment key={`h${p}`}>
              <View
                style={{
                  position: 'absolute',
                  left: size * p,
                  top: 0,
                  width: pin,
                  height: pin,
                  backgroundColor: color,
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  left: size * p,
                  bottom: 0,
                  width: pin,
                  height: pin,
                  backgroundColor: color,
                }}
              />
            </React.Fragment>
          ))}
        </View>
      );
    }




    case 'sparkle': {
      // A four-pointed star: two crossed tapers. The shape iOS uses for
      // anything the model came up with itself.
      const bar = size * 0.9;
      const thick = size * 0.16;
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: thick,
              height: bar,
              borderRadius: thick,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: bar,
              height: thick,
              borderRadius: thick,
              backgroundColor: color,
            }}
          />
        </View>
      );
    }

    case 'heart': {
      // Two filled circles over a rotated square: at icon sizes the
      // union reads as a heart. Filled in the caller's colour, so a
      // favourite is the same glyph in a stronger colour, not a
      // different drawing.
      const c = size * 0.38;
      const d = size * 0.58;
      const circle = {
        position: 'absolute' as const,
        width: c,
        height: c,
        borderRadius: c / 2,
        backgroundColor: color,
      };
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              ...circle,
              left: size * 0.12,
              top: size * 0.1,
            }}
          />
          <View
            style={{
              ...circle,
              left: size * 0.5,
              top: size * 0.1,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: d,
              height: d,
              borderRadius: d * 0.1,
              backgroundColor: color,
              left: size * 0.5 - d / 2,
              top: size * 0.52 - d / 2,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );
    }

    case 'mic': {
      // A capsule over a cradle: the universal microphone mark,
      // drawn from the same filled bars as the other glyphs.
      const w = size * 0.36;
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: w,
              height: size * 0.58,
              borderRadius: w / 2,
              backgroundColor: color,
              left: (size - w) / 2,
              top: size * 0.04,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.72,
              height: size * 0.72,
              borderRadius: size * 0.36,
              borderWidth: Math.max(1.4, size * 0.08),
              borderColor: color,
              borderTopColor: 'transparent',
              left: size * 0.14,
              top: size * 0.18,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: Math.max(1.6, size * 0.09),
              height: size * 0.2,
              backgroundColor: color,
              left: size / 2 - Math.max(1.6, size * 0.09) / 2,
              top: size * 0.72,
            }}
          />
        </View>
      );
    }

    case 'speaker': {
      // A speaker cone (rotated square point) with two sound bars.
      const d = size * 0.42;
      const bar = (h: number, left: number) => (
        <View
          key={left}
          style={{
            position: 'absolute',
            width: Math.max(1.6, size * 0.09),
            height: h,
            borderRadius: size * 0.05,
            backgroundColor: color,
            left,
            top: (size - h) / 2,
          }}
        />
      );
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: d,
              height: d,
              borderRadius: d * 0.12,
              backgroundColor: color,
              left: size * 0.16,
              top: size / 2 - d / 2,
              transform: [{ rotate: '45deg' }],
            }}
          />
          {bar(size * 0.34, size * 0.48)}
          {bar(size * 0.58, size * 0.66)}
          {bar(size * 0.82, size * 0.84)}
        </View>
      );
    }

    case 'image': {
      // A framed picture: border + sun dot + mountain slope.
      const inset = Math.max(1.2, size * 0.07);
      return (
        <View
          style={[
            styles.box,
            {
              width: size,
              height: size,
              borderWidth: inset,
              borderColor: color,
              borderRadius: size * 0.14,
            },
            style,
          ]}
        >
          <View
            style={{
              position: 'absolute',
              width: size * 0.16,
              height: size * 0.16,
              borderRadius: size * 0.08,
              backgroundColor: color,
              left: size * 0.2,
              top: size * 0.18,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.62,
              height: size * 0.4,
              backgroundColor: color,
              left: size * 0.14,
              bottom: size * 0.1,
              transform: [{ rotate: '-18deg' }],
              borderTopLeftRadius: size * 0.18,
            }}
          />
        </View>
      );
    }

    case 'camera': {
      // Body with a top nub and a lens ring.
      const lens = size * 0.34;
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              width: size * 0.3,
              height: size * 0.14,
              backgroundColor: color,
              left: size * 0.35,
              top: size * 0.1,
              borderTopLeftRadius: size * 0.06,
              borderTopRightRadius: size * 0.06,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: size * 0.86,
              height: size * 0.62,
              backgroundColor: color,
              left: size * 0.07,
              top: size * 0.26,
              borderRadius: size * 0.12,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: lens,
              height: lens,
              borderRadius: lens / 2,
              backgroundColor: 'transparent',
              borderWidth: Math.max(1.4, size * 0.08),
              borderColor: color,
              left: (size - lens) / 2,
              top: size * 0.4,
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

    case 'reply': {
      // A left-pointing arrow with a short dropped tail: the universal
      // "answer this" mark, drawn in the same bar language as send.
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              position: 'absolute',
              left: size * 0.3,
              top: size * 0.42,
              width: size * 0.56,
              height: t,
              borderRadius: t / 2,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: size * 0.18,
              top: size * 0.42,
              width: size * 0.3,
              height: t,
              borderRadius: t / 2,
              backgroundColor: color,
              transform: [{ rotate: '-45deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: size * 0.18,
              top: size * 0.42,
              width: size * 0.3,
              height: t,
              borderRadius: t / 2,
              backgroundColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              right: size * 0.12,
              top: size * 0.42,
              width: t,
              height: size * 0.34,
              borderRadius: t / 2,
              backgroundColor: color,
            }}
          />
        </View>
      );
    }

    case 'send':
      // An arrow pointing right, the way Evorez Ai draws its send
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

    case 'bell':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: size * 0.62,
              height: size * 0.58,
              borderTopLeftRadius: size * 0.3,
              borderTopRightRadius: size * 0.3,
              borderBottomLeftRadius: size * 0.12,
              borderBottomRightRadius: size * 0.12,
              backgroundColor: color,
              marginTop: size * 0.08,
            }}
          />
          <View
            style={{
              width: size * 0.82,
              height: t * 1.4,
              borderRadius: t,
              backgroundColor: color,
              marginTop: size * 0.04,
            }}
          />
          <View
            style={{
              width: size * 0.2,
              height: size * 0.12,
              borderRadius: size * 0.1,
              backgroundColor: color,
              marginTop: size * 0.06,
            }}
          />
        </View>
      );

    case 'mail':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: size * 0.86,
              height: size * 0.64,
              borderWidth: t * 1.25,
              borderColor: color,
              borderRadius: size * 0.08,
            }}
          />
          <View
            style={{
              width: size * 0.48,
              height: t * 1.2,
              backgroundColor: color,
              transform: [{ rotate: '45deg' }],
              marginTop: -size * 0.12,
            }}
          />
          <View
            style={{
              width: size * 0.48,
              height: t * 1.2,
              backgroundColor: color,
              transform: [{ rotate: '-45deg' }],
              marginTop: -size * 0.12,
            }}
          />
        </View>
      );

    case 'document':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: size * 0.62,
              height: size * 0.82,
              borderWidth: t * 1.25,
              borderColor: color,
              borderRadius: size * 0.06,
            }}
          />
          {[0.32, 0.48, 0.64].map(top => (
            <View
              key={top}
              style={{
                position: 'absolute',
                top: size * top,
                width: size * 0.36,
                height: t,
                borderRadius: t,
                backgroundColor: color,
              }}
            />
          ))}
        </View>
      );

    case 'share':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: t * 1.5,
              height: size * 0.58,
              backgroundColor: color,
              marginTop: -size * 0.12,
            }}
          />
          <View
            style={{
              width: size * 0.42,
              height: size * 0.42,
              borderLeftWidth: t * 1.4,
              borderTopWidth: t * 1.4,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
              marginTop: -size * 0.28,
            }}
          />
          <View
            style={{
              width: size * 0.68,
              height: size * 0.48,
              borderWidth: t * 1.3,
              borderTopWidth: 0,
              borderColor: color,
              borderBottomLeftRadius: size * 0.08,
              borderBottomRightRadius: size * 0.08,
              marginTop: size * 0.1,
            }}
          />
        </View>
      );

    case 'star':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          {[0, 45, 90, 135].map(degrees => (
            <View
              key={degrees}
              style={{
                position: 'absolute',
                width: size * 0.82,
                height: t * 1.35,
                borderRadius: t,
                backgroundColor: color,
                transform: [{ rotate: `${degrees}deg` }],
              }}
            />
          ))}
        </View>
      );

    case 'x':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          {[45, -45].map(degrees => (
            <View
              key={degrees}
              style={{
                position: 'absolute',
                width: size * 0.82,
                height: t * 1.5,
                borderRadius: t,
                backgroundColor: color,
                transform: [{ rotate: `${degrees}deg` }],
              }}
            />
          ))}
        </View>
      );

    case 'more':
      return (
        <View
          style={[
            styles.box,
            { width: size, height: size, flexDirection: 'row' },
            style,
          ]}
        >
          {[-1, 0, 1].map(offset => (
            <View
              key={offset}
              style={{
                width: size * 0.16,
                height: size * 0.16,
                borderRadius: size * 0.08,
                backgroundColor: color,
                marginHorizontal: size * 0.055,
              }}
            />
          ))}
        </View>
      );

    case 'pin':
      return (
        <View style={[styles.box, { width: size, height: size }, style]}>
          <View
            style={{
              width: size * 0.52,
              height: size * 0.34,
              borderRadius: size * 0.06,
              backgroundColor: color,
              transform: [{ rotate: '-35deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.42,
              width: size * 0.72,
              height: t * 1.4,
              backgroundColor: color,
              transform: [{ rotate: '-35deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              bottom: size * 0.04,
              width: t * 1.4,
              height: size * 0.48,
              backgroundColor: color,
              transform: [{ rotate: '35deg' }],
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
