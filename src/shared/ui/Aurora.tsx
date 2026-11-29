import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useTheme } from '../theme';
import { DAYLIGHT_GLOWS, dayLightAt, glow } from '../theme/color';

export interface AuroraProps {
  /**
   * A colour that leads the light — an entry's mood, the recording red. The
   * other glows follow the time of day.
   */
  tint?: string;
  /** 0..1 — how present the light is. Reading screens want less than home. */
  strength?: number;
  /** Where the light gathers. */
  focus?: 'top' | 'centre';
  style?: StyleProp<ViewStyle>;
}

/**
 * Living light behind a screen: three soft glows drifting on slow, unrelated
 * cycles (23 s, 31 s, 37 s), so the pattern never visibly repeats.
 *
 * Calm by construction — nothing moves faster than a slow breath. Every frame
 * is a transform on the UI thread; nothing re-renders and the JS thread is
 * never touched, so transcription and recording never cost it a frame. With
 * Reduce Motion on, the light simply holds still.
 */
export function Aurora({ tint, strength = 1, focus = 'top', style }: AuroraProps) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  const [warm, cool] = DAYLIGHT_GLOWS[dayLightAt()];
  // Dark mode wants the light lower: a bright glow at night is a torch in the face.
  const alpha = (theme.isDark ? 0.26 : 0.42) * strength;
  const size = width * 1.35;
  const top = focus === 'top' ? -size * 0.45 : height * 0.5 - size * 0.75;

  const orbs = useMemo(
    () => [
      {
        color: tint ?? cool,
        x: -size * 0.3,
        y: top,
        period: 23_000,
        drift: 0.12,
      },
      {
        color: warm,
        x: width - size * 0.65,
        y: top + size * 0.18,
        period: 31_000,
        drift: 0.1,
      },
      {
        color: tint ?? theme.colors.accent,
        x: width * 0.1 - size * 0.25,
        y: top + size * 0.62,
        period: 37_000,
        drift: 0.14,
      },
    ],
    [cool, warm, tint, size, top, width, theme.colors.accent],
  );

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.clip, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {orbs.map((orb, i) => (
        <Orb
          key={i}
          color={orb.color}
          alpha={i === 1 ? alpha * 0.8 : alpha}
          size={size}
          left={orb.x}
          top={orb.y}
          period={orb.period}
          drift={orb.drift * width}
          still={reduceMotion}
        />
      ))}
    </View>
  );
}

function Orb({
  color,
  alpha,
  size,
  left,
  top,
  period,
  drift,
  still,
}: {
  color: string;
  alpha: number;
  size: number;
  left: number;
  top: number;
  period: number;
  drift: number;
  still: boolean;
}) {
  const phase = useDrift(period, still);

  const animated = useAnimatedStyle(() => {
    const t = phase.value;
    // Two sines a quarter-cycle apart trace a slow ellipse.
    const a = Math.sin(t * Math.PI * 2);
    const b = Math.cos(t * Math.PI * 2);
    return {
      opacity: 0.82 + 0.18 * a,
      transform: [{ translateX: a * drift }, { translateY: b * drift * 0.7 }, { scale: 1 + 0.08 * b }],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left,
          top,
          width: size,
          height: size,
          experimental_backgroundImage: glow(color, alpha),
        },
        animated,
      ]}
    />
  );
}

/** 0 → 1 over `period`, forever, on the UI thread. Holds at 0 when still. */
export function useDrift(period: number, still: boolean): SharedValue<number> {
  const phase = useSharedValue(0);
  useEffect(() => {
    if (still) {
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(withTiming(1, { duration: period, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(phase);
  }, [period, phase, still]);
  return phase;
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
