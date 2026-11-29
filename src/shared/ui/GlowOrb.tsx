import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, type SharedValue } from 'react-native-reanimated';

import { glow, withAlpha } from '../theme/color';
import { useDrift } from './Aurora';

export interface GlowOrbProps {
  /** Diameter of the solid core, in points. The glow reaches well beyond it. */
  size: number;
  color: string;
  /**
   * 0..1, driven from outside on the UI thread — a voice level, a breath.
   * The glow and core swell with it.
   */
  swell?: SharedValue<number>;
  /** A slow resting breath (8 s) when nothing else is moving it. */
  idle?: boolean;
  /** Rings that travel outward, like sound leaving — for "I am listening". */
  ripple?: boolean;
  children?: ReactNode;
}

const RIPPLES = 3;

/**
 * A soft, living light with something solid at its centre.
 *
 * Used where the app wants you to feel it is with you: the record button,
 * the breathing exercise, the empty journal. All motion is transforms on the
 * UI thread.
 */
export function GlowOrb({ size, color, swell, idle = false, ripple = false, children }: GlowOrbProps) {
  const reduceMotion = useReducedMotion();
  const breath = useDrift(8_000, !idle || reduceMotion);
  const wave = useDrift(2_400, !ripple || reduceMotion);

  const glowStyle = useAnimatedStyle(() => {
    const rest = idle ? Math.sin(breath.value * Math.PI * 2) * 0.5 + 0.5 : 0;
    const s = swell ? swell.value : 0;
    return {
      opacity: 0.7 + 0.3 * Math.max(rest, s),
      transform: [{ scale: 0.92 + rest * 0.1 + s * 0.45 }],
    };
  });

  const coreStyle = useAnimatedStyle(() => {
    const rest = idle ? Math.sin(breath.value * Math.PI * 2) * 0.5 + 0.5 : 0;
    const s = swell ? swell.value : 0;
    return { transform: [{ scale: 1 + rest * 0.035 + s * 0.08 }] };
  });

  // The glow spills past the core without taking layout space, so the orb
  // sits in a layout exactly like a plain button of `size`.
  const box = size * 3;
  const spill = (box - size) / 2;

  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: -spill,
            top: -spill,
            width: box,
            height: box,
            experimental_backgroundImage: glow(color, 0.55),
          },
          glowStyle,
        ]}
      />
      {ripple &&
        !reduceMotion &&
        Array.from({ length: RIPPLES }, (_, i) => (
          <Ripple key={i} wave={wave} offset={i / RIPPLES} size={size} color={color} />
        ))}
      <Animated.View style={coreStyle}>{children}</Animated.View>
    </View>
  );
}

function Ripple({
  wave,
  offset,
  size,
  color,
}: {
  wave: SharedValue<number>;
  offset: number;
  size: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    const t = (wave.value + offset) % 1;
    return { opacity: 0.5 * (1 - t), transform: [{ scale: 1 + t * 1.15 }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ripple,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: withAlpha(color, 0.8),
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  ripple: { position: 'absolute', borderWidth: 1.5 },
});
