import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

/**
 * The iOS segmented control.
 *
 * The selection is a capsule that floats *above* the track rather than
 * a colour painted into it — that is what makes the iOS one read as a
 * control and not as three buttons. It carries a small shadow, and it
 * slides from one segment to the next instead of jumping.
 *
 * The track is a rounded rectangle rather than a pill: iOS draws it
 * with a radius of about a third of its height, which is what makes it
 * look like a recessed tray.
 *
 * The capsule is measured against an inner row rather than against the
 * track, because the track has a two-point inset and an absolutely
 * positioned child does not measure from the same edge as a laid-out
 * one. Measuring both from the same inner row is the only way the
 * capsule can line up with the labels.
 */

export type SegmentOption<T extends string> = {
  key: T;
  label: string;
  /** Read out by a screen reader, and shown under the control. */
  hint?: string;
};

export function IOSSegmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<SegmentOption<T>>;
  onChange: (next: T) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    options.findIndex(o => o.key === value),
  );

  const progress = useRef(new Animated.Value(index)).current;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: index,
      duration: 240,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => {
      animation.stop();
      progress.stopAnimation();
    };
  }, [index, progress]);

  const segmentWidth = width > 0 ? width / options.length : 0;

  const onLayout = (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  };

  const translate = progress.interpolate({
    inputRange: options.map((_, i) => i),
    outputRange: options.map((_, i) => i * segmentWidth),
  });

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.track,
          {
            backgroundColor:
              theme.mode === 'dark'
                ? 'rgba(120, 120, 128, 0.24)'
                : 'rgba(120, 120, 128, 0.12)',
          },
        ]}
        accessibilityRole="radiogroup"
      >
        <View style={styles.inner} onLayout={onLayout}>
          {options.map(option => {
            const active = option.key === value;
            return (
              <Pressable
                key={option.key}
                onPress={() => onChange(option.key)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={
                  option.hint ? `${option.label}. ${option.hint}` : option.label
                }
                style={styles.segment}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    {
                      color: active ? theme.ink : theme.inkSoft,
                      fontWeight: active ? '600' : '400',
                    },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}

          {segmentWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.selection,
                {
                  width: segmentWidth,
                  backgroundColor:
                    theme.mode === 'dark' ? '#3A3A3C' : '#FFFFFF',
                  shadowColor: '#000',
                  shadowOpacity: theme.mode === 'dark' ? 0.5 : 0.16,
                  shadowRadius: 5,
                  shadowOffset: { width: 0, height: 2 },
                  elevation: 3,
                  transform: [{ translateX: translate }],
                },
              ]}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  track: {
    borderRadius: 10,
    padding: 2,
    minHeight: 34,
  },
  // The row the segments and the capsule both live in. It carries the
  // track's inset so that the capsule and the labels measure from the
  // same edge.
  inner: {
    flexDirection: 'row',
    position: 'relative',
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    zIndex: 1,
  },
  label: { fontSize: 13.5 },
  selection: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 8,
  },
});
