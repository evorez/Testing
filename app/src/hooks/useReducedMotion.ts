import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Follow the OS reduced-motion preference without blocking first paint. */
export function useReducedMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    const apply = (value: boolean) => {
      if (mounted) setReduceMotion(value);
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

  return reduceMotion;
}
