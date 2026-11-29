import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { Text, type TextProps } from './Text';

export interface CountUpProps extends Omit<TextProps, 'children'> {
  /** Numbers count; anything else ("<1") is shown as it is. */
  value: number | string;
  duration?: number;
}

/**
 * A number that rolls up to its value — a small "look what you've done".
 *
 * Runs on requestAnimationFrame for well under a second, then stops; the
 * Text only re-renders while the number is actually changing.
 */
export function CountUp({ value, duration = 700, ...text }: CountUpProps) {
  const reduceMotion = useReducedMotion();
  const target = typeof value === 'number' ? value : null;
  const [shown, setShown] = useState(target ?? 0);
  const from = useRef(0);

  useEffect(() => {
    if (target === null) return;
    const start = from.current;
    from.current = target;
    if (reduceMotion || start === target) {
      const frame = requestAnimationFrame(() => setShown(target));
      return () => cancelAnimationFrame(frame);
    }
    const began = Date.now();
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - began) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(start + (target - start) * eased));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, reduceMotion]);

  return <Text {...text}>{target === null ? value : shown}</Text>;
}
