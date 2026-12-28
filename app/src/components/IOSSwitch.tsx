import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

/**
 * An iOS switch.
 *
 * React Native's own `Switch` draws the Android switch on an Android
 * phone: a squat rectangle with a flat track. The iOS switch is a
 * different shape and a different behaviour — a wide pill, a round
 * white knob that lifts off the surface, and a spring that carries the
 * knob from one end to the other.
 *
 * So this draws the iOS one: 51 × 31 points, a 27-point knob, and a
 * cubic curve with a touch of overshoot. The knob is a `View` with a
 * shadow rather than an image, which keeps the app free of native image
 * assets.
 *
 * The knob never sits half way: it is either at one end or the other,
 * and the animation is what tells the two apart.
 */

/** The switch's own size, in points. */
const TRACK_W = 51;
const TRACK_H = 31;
const KNOB = 27;
/** How far the knob travels. */
const TRAVEL = TRACK_W - KNOB - 2;

export function IOSSwitch({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const progress = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: value ? 1 : 0,
      duration: 220,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    }).start();
  }, [value, progress]);

  const knobLeft = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 2 + TRAVEL],
  });

  // The track's colour crosses over as the knob travels, the way iOS
  // fades the green in rather than snapping it.
  const trackColor = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [theme.switchOff, theme.switchOff, theme.switchOn],
  });

  return (
    <Animated.View
      style={[
        styles.track,
        {
          backgroundColor: trackColor,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.knob,
          {
            backgroundColor: theme.knob,
            shadowColor: '#000',
            shadowOpacity: theme.mode === 'dark' ? 0.5 : 0.22,
            shadowRadius: 3,
            shadowOffset: { width: 0, height: 2 },
            elevation: 3,
            transform: [{ translateX: knobLeft }],
          },
        ]}
      />

      <Pressable
        onPress={() => !disabled && onValueChange(!value)}
        disabled={disabled}
        accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled: !!disabled }}
        accessibilityLabel={accessibilityLabel}
        hitSlop={8}
        style={styles.hit}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    justifyContent: 'center',
  },
  knob: {
    position: 'absolute',
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
  },
  hit: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
});
