import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  FadeIn as Enter,
  ZoomIn,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useWavRecorder } from '../../core/audio/useWavRecorder';
import { useServices } from '../../services/ServiceProvider';
import { describeError, isPermissionError } from '../../shared/errors';
import { formatDuration } from '../../shared/format';
import { haptic } from '../../shared/haptics';
import { useTheme } from '../../shared/theme';
import { Aurora, Button, Card, FadeIn, Glyph, GlowOrb, IconButton, PressableScale, Text } from '../../shared/ui';
import { PROMPTS, nextPromptIndex } from './prompts';

/** Bars in the live waveform. One per audio buffer, newest on the right. */
const WAVE_BARS = 48;
/** Below this, discarding needs no confirmation — it was a false start. */
const CONFIRM_DISCARD_AFTER_MS = 5_000;
/** How long the "saved" moment holds before the journal comes back. */
const SAVED_HOLD_MS = 1_400;

export default function RecordScreen() {
  const theme = useTheme();
  const router = useRouter();
  const services = useServices();
  const recorder = useWavRecorder();
  const insets = useSafeAreaInsets();

  const [errorText, setErrorText] = useState('');
  const [needsSettings, setNeedsSettings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const reduceMotion = useReducedMotion();
  const [promptIndex, setPromptIndex] = useState(() => Math.floor(Math.random() * PROMPTS.length));

  const isRecording = recorder.state === 'recording';
  const isPaused = recorder.state === 'paused';
  /** A recording exists — live or paused — that Stop would save. */
  const inSession = isRecording || isPaused;

  // Waveform history. Each new buffer advances `durationMs`, so that is the
  // tick. Updating state during render on a changed input is React's
  // sanctioned alternative to an effect here.
  const [wave, setWave] = useState<number[]>([]);
  const [lastTick, setLastTick] = useState(recorder.durationMs);
  if (recorder.durationMs !== lastTick) {
    setLastTick(recorder.durationMs);
    setWave(recorder.durationMs === 0 ? [] : (prev) => [...prev.slice(-(WAVE_BARS - 1)), recorder.level]);
  }

  // Your voice, smoothed on the UI thread. The orb reads it every frame
  // without a single re-render.
  const voice = useSharedValue(0);
  useEffect(() => {
    voice.value = withSpring(isRecording ? recorder.level : 0, { damping: 18, stiffness: 170 });
  }, [voice, isRecording, recorder.level]);

  const report = useCallback((error: unknown) => {
    setErrorText(describeError(error));
    setNeedsSettings(isPermissionError(error));
  }, []);

  const start = useCallback(async () => {
    setErrorText('');
    setNeedsSettings(false);
    try {
      await recorder.start();
      haptic.firm();
    } catch (error) {
      report(error);
    }
  }, [recorder, report]);

  /**
   * Save and leave. No AI runs here: the entry row and its job are written,
   * then we navigate straight back. The user never watches a spinner for
   * something that takes tens of seconds.
   */
  const stop = useCallback(async () => {
    if (!services) return;
    setSaving(true);
    try {
      const recording = await recorder.stop();
      await services.journal.createEntryFromRecording(recording);
      // A beat to feel it land before the journal returns: what you said is
      // safe, and saying it counted for something.
      setSaved(true);
      haptic.success();
      setTimeout(() => router.back(), reduceMotion ? SAVED_HOLD_MS / 2 : SAVED_HOLD_MS);
    } catch (error) {
      report(error);
      setSaving(false);
    }
  }, [recorder, router, services, report, reduceMotion]);

  const resume = useCallback(async () => {
    setErrorText('');
    try {
      await recorder.resume();
      haptic.soft();
    } catch (error) {
      report(error);
    }
  }, [recorder, report]);

  // BeatN has no background audio mode, so the OS cuts the microphone when the
  // app leaves the foreground. Pause — never save and navigate: closing a
  // screen while the app is in the background left a black screen on return.
  // The paused file is checkpointed, so even a kill loses nothing.
  useEffect(() => {
    if (!isRecording) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') recorder.pause();
    });
    return () => subscription.remove();
  }, [isRecording, recorder]);

  const discard = useCallback(() => {
    recorder.cancel();
    router.back();
  }, [recorder, router]);

  const close = useCallback(() => {
    if (!inSession || recorder.durationMs < CONFIRM_DISCARD_AFTER_MS) {
      discard();
      return;
    }
    Alert.alert('Discard this recording?', 'What you’ve said so far will not be saved.', [
      { text: 'Keep recording', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: discard },
    ]);
  }, [discard, inSession, recorder.durationMs]);

  // Android's Back button. iOS blocks the swipe-back on this screen; on
  // Android, Back would close it and silently drop the recording. While a
  // recording exists, Back behaves like ✕ (asking before discarding); while
  // saving, it waits; otherwise it closes the screen as usual.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (saving || saved) return true;
      if (!inSession) return false;
      close();
      return true;
    });
    return () => subscription.remove();
  }, [saving, saved, inSession, close]);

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
      {/* The light warms toward the recording colour while you talk. */}
      <Aurora
        tint={inSession ? theme.colors.recording : undefined}
        focus="centre"
        strength={inSession ? 0.7 : 0.9}
      />
      <View style={styles.topBar}>
        <IconButton
          icon="close"
          accessibilityLabel={inSession ? 'Discard recording' : 'Close'}
          onPress={close}
          disabled={saving}
        />
        <View
          style={[
            styles.privacy,
            { backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radius.pill },
          ]}>
          <Glyph name="lock" color={theme.colors.inkMuted} size={11} />
          <Text variant="captionStrong" tone="muted">
            On this phone only
          </Text>
        </View>
        <View style={styles.topBarSpacer} />
      </View>

      <View style={[styles.fill, styles.centre, { gap: theme.spacing.xl }]}>
        {inSession || saving ? (
          <>
            <View style={{ gap: theme.spacing.xs }}>
              <Text
                variant="timer"
                align="center"
                accessibilityRole="timer"
                accessibilityLabel={`${isPaused ? 'Paused' : 'Recording'}, ${formatDuration(recorder.durationMs)}`}>
                {formatDuration(recorder.durationMs)}
              </Text>
              <Text variant="caption" tone="muted" align="center">
                {saving ? 'Saving…' : isPaused ? 'Paused' : 'Listening'}
              </Text>
            </View>
            <View style={{ opacity: isPaused ? 0.35 : 1 }}>
              <Waveform levels={wave} />
            </View>
            <Text variant="reading" tone="faint" align="center" style={{ fontStyle: 'italic' }}>
              “{PROMPTS[promptIndex]}”
            </Text>
          </>
        ) : (
          <FadeIn style={{ gap: theme.spacing.lg, alignItems: 'center' }}>
            <Text variant="label" tone="faint">
              A place to start
            </Text>
            {/* Keyed by prompt, so a new one fades in rather than snapping. */}
            <Animated.View key={promptIndex} entering={Enter.duration(500)}>
              <Text variant="display" align="center">
                {PROMPTS[promptIndex]}
              </Text>
            </Animated.View>
            <Pressable
              onPress={() => {
                haptic.tick();
                setPromptIndex(nextPromptIndex);
              }}
              accessibilityRole="button"
              hitSlop={12}>
              <Text variant="captionStrong" tone="accent">
                Another prompt
              </Text>
            </Pressable>
          </FadeIn>
        )}
      </View>

      {errorText !== '' && (
        <Card variant="flat" style={{ marginBottom: theme.spacing.lg }}>
          <Text variant="body" tone="danger">
            {errorText}
          </Text>
          {needsSettings && (
            <Button label="Open Settings" variant="secondary" onPress={() => Linking.openSettings()} />
          )}
        </Card>
      )}

      <View style={[styles.centre, { gap: theme.spacing.md }]}>
        <View style={styles.controls}>
          {/* Same width either side, so the main button stays centred. */}
          <View style={styles.sideSlot}>
            {inSession && !saving && (
              <PressableScale
                onPress={
                  isPaused
                    ? resume
                    : () => {
                        recorder.pause();
                        haptic.soft();
                      }
                }
                pressedScale={0.9}
                accessibilityRole="button"
                accessibilityLabel={isPaused ? 'Resume recording' : 'Pause recording'}
                style={[
                  styles.sideButton,
                  { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                ]}>
                <Glyph name={isPaused ? 'mic' : 'pause'} color={theme.colors.ink} size={20} />
              </PressableScale>
            )}
          </View>
          <RecordControl
            state={saving ? 'saving' : isRecording ? 'recording' : isPaused ? 'paused' : 'idle'}
            voice={voice}
            onPress={inSession ? stop : start}
          />
          <View style={styles.sideSlot} />
        </View>
        <Text variant="caption" tone="muted" align="center">
          {saving
            ? 'One moment'
            : isPaused
              ? 'Paused. Resume to keep going, or tap ■ to save.'
              : isRecording
                ? 'Tap ■ to save. Pause any time.'
                : 'Tap to start talking'}
        </Text>
      </View>

      {saved && <SavedMoment />}
    </View>
  );
}

/** The moment after Stop: a bloom of light, a tick, and a kind word. */
function SavedMoment() {
  const theme = useTheme();
  return (
    <Animated.View
      entering={Enter.duration(260)}
      style={[
        StyleSheet.absoluteFill,
        styles.centre,
        { backgroundColor: theme.colors.background, gap: theme.spacing.xl },
      ]}
      accessibilityViewIsModal
      accessibilityLiveRegion="assertive"
      accessibilityLabel="Saved. Thank you for taking a moment for yourself.">
      <Aurora tint={theme.colors.success} focus="centre" />
      <Animated.View entering={ZoomIn.springify().damping(14).stiffness(140)}>
        <GlowOrb size={88} color={theme.colors.success}>
          <View style={[styles.savedCore, { backgroundColor: theme.colors.success }]}>
            <Glyph name="check" color="#FFFFFF" size={40} />
          </View>
        </GlowOrb>
      </Animated.View>
      <Animated.View entering={Enter.duration(500).delay(260)} style={{ gap: theme.spacing.xs }}>
        <Text variant="display" align="center">
          Saved
        </Text>
        <Text variant="body" tone="muted" align="center">
          Thank you for taking a moment for yourself.
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

function Waveform({ levels }: { levels: number[] }) {
  const theme = useTheme();
  const padded = [...Array(Math.max(0, WAVE_BARS - levels.length)).fill(0), ...levels];

  return (
    <View style={styles.wave} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {padded.map((level, i) => (
        <View
          key={i}
          style={[
            styles.waveBar,
            {
              // A floor keeps silence visible as a quiet line rather than nothing.
              // `level` is already on a decibel scale (0..1), so it maps straight to height.
              height: 4 + level * 60,
              backgroundColor: theme.colors.recording,
              opacity: 0.25 + (i / WAVE_BARS) * 0.75,
            },
          ]}
        />
      ))}
    </View>
  );
}

const CONTROL = 84;

function RecordControl({
  state,
  voice,
  onPress,
}: {
  state: 'idle' | 'recording' | 'paused' | 'saving';
  voice: SharedValue<number>;
  onPress: () => void;
}) {
  const theme = useTheme();
  const live = state === 'recording' || state === 'paused';
  const fill = state === 'idle' ? theme.colors.accent : theme.colors.recording;

  // Idle, the orb breathes slowly — an invitation. Recording, it swells with
  // your voice and rings travel outward, so you can see it hearing you.
  return (
    <View style={styles.controlBox}>
      <GlowOrb size={CONTROL} color={fill} swell={voice} idle={state === 'idle'} ripple={state === 'recording'}>
        <PressableScale
          onPress={onPress}
          disabled={state === 'saving'}
          pressedScale={0.92}
          accessibilityRole="button"
          accessibilityLabel={live ? 'Stop and save' : 'Start recording'}
          style={[
            styles.control,
            {
              backgroundColor: fill,
              boxShadow: `0 10px 28px ${theme.colors.shadow}`,
            },
          ]}>
          {state === 'saving' ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Glyph
              name={live ? 'stop' : 'mic'}
              color={state === 'idle' ? theme.colors.onAccent : '#FFFFFF'}
              size={live ? 30 : 34}
            />
          )}
        </PressableScale>
      </GlowOrb>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topBarSpacer: { width: 40 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6 },
  wave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 72, gap: 3 },
  waveBar: { width: 3, borderRadius: 2 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  sideSlot: { width: 64, alignItems: 'center' },
  sideButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlBox: { width: CONTROL * 1.7, height: CONTROL * 1.7, alignItems: 'center', justifyContent: 'center' },
  savedCore: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  control: {
    width: CONTROL,
    height: CONTROL,
    borderRadius: CONTROL / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
