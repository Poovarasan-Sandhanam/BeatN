import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '../../shared/haptics';
import { useTheme } from '../../shared/theme';
import { Aurora, Button, GlowOrb, IconButton, Text } from '../../shared/ui';
import { BREATHS, EXHALE_MS, INHALE_MS, PHASE_WORDS, breathAt, type BreathMoment } from './breathing';

/** A beat to arrive before the first breath — nobody breathes on command mid-tap. */
const SETTLE_MS = 1_800;
const ORB = 132;

const ease = Easing.inOut(Easing.sin);

/**
 * One minute to slow down. Offered after a heavy entry, open to anyone.
 *
 * The orb is the instruction: it swells as you breathe in and sinks as you
 * breathe out, and a soft tap marks each turn so you can close your eyes.
 * The animation runs on the UI thread; the JS side only wakes at each turn.
 */
export default function BreatheScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [moment, setMoment] = useState<BreathMoment | null>(null);
  const swell = useSharedValue(0);
  const startedAt = useRef(0);

  // Each turn schedules the next from the clock, not from the previous timer,
  // so the rhythm never drifts however late a timer fires.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const turn = () => {
      const now = breathAt(Date.now() - startedAt.current);
      setMoment(now);
      if (now.phase === 'done') {
        swell.value = withTiming(0.25, { duration: 2_400, easing: ease });
        haptic.success();
        return;
      }
      haptic.soft();
      swell.value =
        now.phase === 'in'
          ? withTiming(1, { duration: now.remainingMs, easing: ease })
          : withTiming(0, { duration: now.remainingMs, easing: ease });
      timer = setTimeout(turn, now.remainingMs + 20);
    };
    timer = setTimeout(() => {
      startedAt.current = Date.now();
      turn();
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      cancelAnimation(swell);
    };
  }, [swell]);

  const close = useCallback(() => router.back(), [router]);
  const talk = useCallback(() => router.replace('/record'), [router]);

  const phase = moment?.phase ?? null;
  const done = phase === 'done';

  return (
    <View
      style={[
        styles.fill,
        {
          backgroundColor: theme.colors.background,
          paddingTop: insets.top + theme.spacing.sm,
          paddingBottom: insets.bottom + theme.spacing.xl,
          paddingHorizontal: theme.spacing.xl,
        },
      ]}>
      <Aurora focus="centre" strength={0.9} />

      <View style={styles.topBar}>
        <IconButton icon="close" accessibilityLabel="Close" onPress={close} />
      </View>

      <View style={[styles.fill, styles.centre]}>
        <GlowOrb size={ORB} color={theme.colors.accent} swell={swell} idle={phase === null}>
          <View style={[styles.core, { backgroundColor: theme.colors.accent }]} />
        </GlowOrb>

        <View style={[styles.words, { marginTop: ORB * 0.9 }]} accessibilityLiveRegion="polite">
          {/* Keyed by breath and phase, so each cue fades in fresh. */}
          <Animated.View
            key={phase === null ? 'settle' : `${moment?.breath}-${phase}`}
            entering={FadeIn.duration(900)}
            exiting={FadeOut.duration(500)}
            style={styles.centre}>
            <Text variant="display" align="center">
              {phase === null ? 'Let’s slow down' : PHASE_WORDS[phase]}
            </Text>
          </Animated.View>
        </View>

        <BreathDots count={BREATHS} current={done ? BREATHS + 1 : (moment?.breath ?? 0)} />
      </View>

      {done ? (
        <Animated.View entering={FadeInDown.duration(700).delay(600)} style={{ gap: theme.spacing.md }}>
          <Text variant="body" tone="muted" align="center">
            If something is on your mind, it can help to say it out loud.
          </Text>
          <Button label="Talk about it" icon="mic" size="large" onPress={talk} />
          <Button label="Back to journal" variant="ghost" onPress={close} />
        </Animated.View>
      ) : (
        <Text variant="caption" tone="faint" align="center">
          In for {INHALE_MS / 1000}, out for {EXHALE_MS / 1000}. Close your eyes if you like — a soft tap
          marks each turn.
        </Text>
      )}
    </View>
  );
}

function BreathDots({ count, current }: { count: number; current: number }) {
  const theme = useTheme();
  return (
    <View
      style={[styles.dots, { marginTop: theme.spacing.xl }]}
      accessible
      accessibilityLabel={
        current > count ? 'All breaths done' : `Breath ${Math.max(current, 1)} of ${count}`
      }>
      {Array.from({ length: count }, (_, i) => (
        <Dot key={i} filled={i < current - 1 || current > count} active={i === current - 1} />
      ))}
    </View>
  );
}

function Dot({ filled, active }: { filled: boolean; active: boolean }) {
  const theme = useTheme();
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: withTiming(active ? 1.5 : 1, { duration: 600 }) }],
    opacity: withTiming(filled || active ? 1 : 0.3, { duration: 600 }),
  }));
  return <Animated.View style={[styles.dot, { backgroundColor: theme.colors.accent }, style]} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center' },
  core: { width: ORB, height: ORB, borderRadius: ORB / 2, opacity: 0.92 },
  words: {
    height: 90,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { flexDirection: 'row', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
