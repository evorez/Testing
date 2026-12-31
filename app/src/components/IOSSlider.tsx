import React, { useCallback, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

/**
 * An iOS slider.
 *
 * A hairline track with a white knob on it. The knob is 28 points
 * across, the track is 4, and the whole thing sits in a 44-point tall
 * box so that it can be dragged with a thumb — the visible track is
 * small, but the thing you touch is not.
 *
 * The value follows the knob: press anywhere on the track and it jumps
 * there, then drag. The steps are honoured, so a slider with a step of
 * 0.05 lands on 0.05, 0.10 and so on rather than on whatever the
 * finger happened to be over.
 *
 * The gesture is handled with the responder system rather than with
 * `PanResponder`. A `PanResponder` wraps the responder in a gesture
 * arena and a velocity tracker, and it swallows the touch history that
 * the plain responder needs — which is exactly the information this
 * control is about: where the finger is, right now.
 */

const KNOB = 28;
const TRACK = 4;
/** The height of the box the slider lives in. */
const BOX = 44;

export function IOSSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  // The width the value was last computed against, so a drag that
  // starts before the layout lands still works.
  const widthRef = useRef(0);
  const bubbleProgress = useRef(new Animated.Value(0)).current;

  const animateBubble = (toValue: number) => {
    Animated.spring(bubbleProgress, {
      toValue,
      friction: 7,
      tension: 90,
      useNativeDriver: true,
    }).start();
  };

  const clampToStep = useCallback(
    (raw: number) => {
      const bounded = Math.min(max, Math.max(min, raw));
      if (!step) return bounded;
      const stepped = min + Math.round((bounded - min) / step) * step;
      // Rounding 0.05 * 20 can leave 1.0000000000000002 behind.
      const decimals = (String(step).split('.')[1] ?? '').length;
      return Math.min(max, Math.max(min, +stepped.toFixed(decimals)));
    },
    [min, max, step],
  );

  const valueFromX = useCallback(
    (x: number) => {
      // Before the layout lands the slider has no width, so there is no
      // way to tell where along the track the finger is. Ignoring the
      // touch is better than guessing: a guess would throw the value to
      // one end of the range.
      if (widthRef.current <= KNOB) return null;

      const travel = widthRef.current - KNOB;
      const ratio = Math.min(1, Math.max(0, (x - KNOB / 2) / travel));
      return clampToStep(min + ratio * (max - min));
    },
    [clampToStep, min, max],
  );

  // The handlers close over the props they were created with, so the
  // live versions are read through a ref.
  const live = useRef({ valueFromX, onChange });
  live.current = { valueFromX, onChange };

  const onLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    widthRef.current = next;
    setWidth(next);
  };

  const ratio = max > min ? (value - min) / (max - min) : 0;
  const clamped = Math.min(1, Math.max(0, ratio));
  const knobLeft = width > 0 ? clamped * (width - KNOB) : 0;
  const bubbleScale = bubbleProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.12],
  });
  // The fill runs from the start of the track to the *middle* of the
  // knob, not to its edge — otherwise the fill pokes out from under
  // the knob by half its width.
  const fillWidth = Math.max(0, knobLeft - KNOB / 2);

  const shown = format ? format(value) : String(value);

  const setFromEvent = (event: GestureResponderEvent) => {
    const x = event?.nativeEvent?.locationX;
    if (typeof x !== 'number') return;
    const next = live.current.valueFromX(x);
    if (next === null) return;
    animateBubble(1);
    live.current.onChange(next);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={[styles.label, { color: theme.ink }]}>{label}</Text>
        <Text style={[styles.value, { color: theme.inkFaint }]}>{shown}</Text>
      </View>

      <View
        style={styles.box}
        onLayout={onLayout}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={setFromEvent}
        onResponderMove={setFromEvent}
        onResponderRelease={() => animateBubble(0)}
        onResponderTerminate={() => animateBubble(0)}
        // The slider lives in a scrolling screen. Once the finger is on
        // the knob, the screen must not take the gesture away.
        onResponderTerminationRequest={() => false}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{
          min,
          max,
          now: value,
          text: shown,
        }}
        accessibilityActions={[
          { name: 'increment', label: 'Increase' },
          { name: 'decrement', label: 'Decrease' },
        ]}
        onAccessibilityAction={event => {
          const action = event.nativeEvent.actionName;
          if (action === 'increment') {
            onChange(clampToStep(value + step));
          } else if (action === 'decrement') {
            onChange(clampToStep(value - step));
          }
        }}
      >
        <View style={[styles.track, { backgroundColor: theme.border }]}>
          <View
            style={[
              styles.fill,
              { backgroundColor: theme.ink, width: fillWidth },
            ]}
          />
        </View>

        <Animated.View
          testID="ios-slider-knob"
          pointerEvents="none"
          style={[
            styles.knob,
            {
              backgroundColor:
                theme.mode === 'dark'
                  ? 'rgba(255, 255, 255, 0.24)'
                  : 'rgba(255, 255, 255, 0.88)',
              borderColor:
                theme.mode === 'dark'
                  ? 'rgba(255, 255, 255, 0.38)'
                  : 'rgba(255, 255, 255, 0.96)',
              left: knobLeft,
              shadowColor: '#000',
              shadowOpacity: theme.mode === 'dark' ? 0.6 : 0.25,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 3 },
              elevation: 5,
              transform: [{ scale: bubbleScale }],
            },
          ]}
        >
          <View
            testID="ios-slider-knob-highlight"
            style={[
              styles.knobHighlight,
              {
                backgroundColor:
                  theme.mode === 'dark'
                    ? 'rgba(255, 255, 255, 0.18)'
                    : 'rgba(255, 255, 255, 0.72)',
              },
            ]}
          />
        </Animated.View>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  label: { fontSize: 17, lineHeight: 22 },
  value: {
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  box: {
    height: BOX,
    justifyContent: 'center',
  },
  track: {
    height: TRACK,
    borderRadius: TRACK / 2,
    marginHorizontal: KNOB / 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
  knob: {
    position: 'absolute',
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  knobHighlight: {
    position: 'absolute',
    top: 4,
    left: 6,
    right: 6,
    height: 8,
    borderRadius: 4,
  },
});
