import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

/** Follow the OS reduced-motion preference without blocking first paint. */
export function useReducedMotion(): boolean {
  const theme = useTheme();
  const [systemReduceMotion, setSystemReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    const apply = (value: boolean) => {
      if (mounted) setSystemReduceMotion(value);
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(apply).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      apply,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  // App-level reduced motion and opaque performance mode intentionally use
  // the same motion fallback, while the OS preference remains independent.
  return systemReduceMotion || theme.lowPerformance === true;
}
