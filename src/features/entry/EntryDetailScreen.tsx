import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { prepareForPlayback } from '../../core/audio/audioSession';
import type { JournalEntry } from '../../domain/entry/JournalEntry';
import { toSecondPerson } from '../../domain/entry/secondPerson';
import type { VoiceReading } from '../../domain/voice/voiceCues';
import { useServices } from '../../services/ServiceProvider';
import { formatDuration } from '../../shared/format';
import { useTheme } from '../../shared/theme';
import { Aurora, Button, Card, Chip, FadeIn, Glyph, IconButton, PressableScale, Screen, Text } from '../../shared/ui';
import {
  PROCESSING_STEPS,
  describeStatus,
  formatClockTime,
  formatEntryDate,
  isSilent,
  processingStep,
  spokenText,
  titleOf,
} from '../home/entryStatus';
import { moodLook } from '../home/mood';

export default function EntryDetailScreen() {
  const theme = useTheme();
  const router = useRouter();
  const services = useServices();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [entry, setEntry] = useState<JournalEntry | null | undefined>(undefined);
  const [voice, setVoice] = useState<VoiceReading | null>(null);
  // Set the moment the user confirms a delete. The screen is already on its
  // way out; reloading now would flash "This entry is gone" mid-animation.
  const [deleting, setDeleting] = useState(false);

  // `isCancelled` lets the effect drop a result that arrived after unmount.
  const load = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      if (!services || !id || deleting) return;
      const next = await services.journal.findById(id);
      const reading = next ? await services.journal.voiceReading(next) : null;
      if (isCancelled()) return;
      setEntry(next);
      setVoice(reading);
    },
    [services, id, deleting],
  );

  useEffect(() => {
    let cancelled = false;
    // `load` awaits the database before setting state, so this is not the
    // synchronous cascade the rule guards against — but the rule cannot see
    // through the callback. The cancellation guard handles unmount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load, services?.revision]);

  const confirmDelete = useCallback(() => {
    if (!entry) return;
    Alert.alert('Delete this entry?', 'The recording, transcript and reflection are removed from this phone. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        // Leave first, then delete: the journal updates behind the closing
        // screen instead of the user waiting on the database to go back.
        onPress: () => {
          setDeleting(true);
          router.back();
          void services?.journal.delete(entry.id);
        },
      },
    ]);
  }, [entry, router, services]);

  if (entry === undefined) {
    return (
      <Screen centred scroll={false}>
        <ActivityIndicator color={theme.colors.inkFaint} />
      </Screen>
    );
  }

  if (entry === null) {
    return (
      <Screen centred scroll={false}>
        <Text variant="title" align="center">
          This entry is gone.
        </Text>
        <Text variant="body" tone="muted" align="center">
          It may have been deleted.
        </Text>
        <Button label="Back to journal" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const status = describeStatus(entry.processingState);
  const step = processingStep(entry.processingState);
  const title = titleOf(entry);
  const spoken = spokenText(entry);
  const mood = entry.mood && entry.mood.value !== 'unknown' ? moodLook(entry.mood.value, theme.isDark) : null;

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      {/* Quieter than home: this screen is for reading. Tinted by the entry's mood. */}
      <Aurora tint={mood?.color} strength={0.55} />
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + theme.spacing.sm,
            paddingHorizontal: theme.spacing.lg,
            paddingBottom: theme.spacing.sm,
            backgroundColor: theme.colors.background,
          },
        ]}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        <Pressable onPress={confirmDelete} accessibilityRole="button" hitSlop={12}>
          <Text variant="captionStrong" tone="danger">
            Delete
          </Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xl,
          paddingTop: theme.spacing.md,
          paddingBottom: insets.bottom + theme.spacing.xxxl,
          gap: theme.spacing.xl,
        }}>
        <FadeIn style={{ gap: theme.spacing.md }}>
          <Text variant="label" tone="faint">
            {formatEntryDate(entry.createdAt)} · {formatClockTime(entry.createdAt)}
          </Text>
          <Text variant="display">{title ?? (isSilent(entry) ? 'A quiet moment' : 'Untitled entry')}</Text>
          <View style={styles.chips}>
            <Chip label={formatDuration(entry.audio.durationMs)} />
            {mood && <Chip label={mood.label} dot={mood.color} />}
            {entry.topics.map((topic) => (
              <Chip key={topic.name} label={topic.name} />
            ))}
          </View>
        </FadeIn>

        {status.busy && step !== null && (
          <FadeIn delay={60}>
            <Card variant="flat">
              <View style={styles.busyRow}>
                <ActivityIndicator size="small" color={theme.colors.accent} />
                <Text variant="bodyStrong" tone="accent">
                  {status.label}…
                </Text>
              </View>
              <Stepper current={step} />
              <Text variant="caption" tone="muted">
                You can leave — it carries on in the background.
              </Text>
            </Card>
          </FadeIn>
        )}

        {entry.processingState === 'failed' && (
          <FadeIn delay={60}>
            <Card variant="flat" style={{ backgroundColor: theme.colors.dangerSoft, borderColor: 'transparent' }}>
              <Text variant="bodyStrong" tone="danger">
                Processing didn’t finish.
              </Text>
              <Text variant="caption" tone="muted">
                Your recording is safe. Trying again usually fixes this.
              </Text>
              <Button
                label="Try again"
                variant="secondary"
                onPress={async () => {
                  await services?.journal.retry(entry.id);
                  await load();
                }}
              />
            </Card>
          </FadeIn>
        )}

        {entry.audio.uri && (
          <FadeIn delay={100}>
            <AudioPlayback uri={entry.audio.uri} fallbackDurationMs={entry.audio.durationMs} />
          </FadeIn>
        )}

        {entry.reflection && (
          <FadeIn delay={140}>
            <Card title="Reflection" variant="tinted">
              <Text variant="reading">{toSecondPerson(entry.reflection.summary)}</Text>
              <Text variant="caption" tone="muted">
                Written on this phone{mood ? ` · feels ${mood.label.toLowerCase()}, ${((entry.mood?.confidence ?? 0) * 100).toFixed(0)}% sure` : ''}. BeatN is a journal, not a therapist.
              </Text>
            </Card>
          </FadeIn>
        )}

        {voice && (
          <FadeIn delay={160}>
            <VoiceCard reading={voice} />
          </FadeIn>
        )}

        {entry.transcript && (
          <FadeIn delay={180} style={{ gap: theme.spacing.md }}>
            <Text variant="label" tone="muted">
              What you said
            </Text>
            {spoken ? (
              <Text variant="reading" selectable>
                {spoken}
              </Text>
            ) : (
              <Text variant="body" tone="muted">
                No speech was picked up in this recording. If you did speak, check that BeatN
                can use the microphone in Settings.
              </Text>
            )}
          </FadeIn>
        )}

        {(mood || voice || entry.reflection?.suggestion) && (
          <FadeIn delay={220}>
            <HowYouAre
              moodLabel={mood?.label ?? null}
              moodColor={mood?.color ?? null}
              energy={voice?.energy ?? null}
              suggestion={entry.reflection?.suggestion ?? null}
              onSeePatterns={() => router.push('/insights')}
            />
          </FadeIn>
        )}
      </ScrollView>
    </View>
  );
}

/**
 * The end of the entry: one read of how you were — the mood from your words,
 * the energy from your voice — and one small thing to try today.
 */
function HowYouAre({
  moodLabel,
  moodColor,
  energy,
  suggestion,
  onSeePatterns,
}: {
  moodLabel: string | null;
  moodColor: string | null;
  energy: VoiceReading['energy'] | null;
  suggestion: string | null;
  onSeePatterns: () => void;
}) {
  const theme = useTheme();
  const energyWords = { low: 'low energy', typical: 'steady energy', high: 'lots of energy' };
  const read =
    moodLabel && energy
      ? `You came across ${moodLabel.toLowerCase()}, with ${energyWords[energy]} in your voice.`
      : moodLabel
        ? `You came across ${moodLabel.toLowerCase()}.`
        : energy
          ? `Your voice had ${energyWords[energy]}.`
          : null;

  return (
    <Card title="How you are" variant="raised">
      {read && (
        <View style={styles.voiceHead}>
          {moodColor && <View style={[styles.moodDot, { backgroundColor: moodColor }]} />}
          <Text variant="body" style={styles.fill}>
            {read}
          </Text>
        </View>
      )}
      {suggestion && (
        <View style={[styles.tryToday, { backgroundColor: theme.colors.accentSoft, borderRadius: theme.radius.md }]}>
          <Text variant="label" tone="accent">
            Try today
          </Text>
          <Text variant="body">{suggestion}</Text>
        </View>
      )}
      <PressableScale onPress={onSeePatterns} accessibilityRole="button" hitSlop={8}>
        <Text variant="captionStrong" tone="accent">
          See how this fits your week →
        </Text>
      </PressableScale>
    </Card>
  );
}

const ENERGY_LABEL: Record<VoiceReading['energy'], string> = {
  low: 'Low energy',
  typical: 'Steady energy',
  high: 'High energy',
};

/** What the voice said that the words might not have. */
function VoiceCard({ reading }: { reading: VoiceReading }) {
  const theme = useTheme();
  const meter = { low: 1, typical: 2, high: 3 }[reading.energy];

  return (
    <Card title="How you sounded" variant="flat">
      <View style={styles.voiceHead}>
        <View
          style={styles.meter}
          accessible
          accessibilityLabel={ENERGY_LABEL[reading.energy]}>
          {[1, 2, 3].map((level) => (
            <View
              key={level}
              style={[
                styles.meterBar,
                {
                  height: 6 + level * 5,
                  backgroundColor: level <= meter ? theme.colors.accent : theme.colors.surfaceSunken,
                },
              ]}
            />
          ))}
        </View>
        <Text variant="bodyStrong">{ENERGY_LABEL[reading.energy]}</Text>
      </View>
      {reading.cues.length > 0 ? (
        <View style={styles.chips}>
          {reading.cues.map((cue) => (
            <Chip key={cue.trait} label={capitalise(cue.label)} />
          ))}
        </View>
      ) : (
        <Text variant="body" tone="muted">
          {reading.personal ? 'You sounded like your usual self.' : 'Nothing stood out in your voice.'}
        </Text>
      )}
      <Text variant="caption" tone="faint">
        {reading.personal
          ? 'Compared with your usual voice, measured on this phone.'
          : 'Compared with typical speech. BeatN learns your usual voice after a few entries.'}
      </Text>
    </Card>
  );
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function Stepper({ current }: { current: 0 | 1 | 2 | 3 }) {
  const theme = useTheme();
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityLabel={`Step ${Math.min(current + 1, 3)} of 3: ${PROCESSING_STEPS[Math.min(current, 2)]}`}>
      {PROCESSING_STEPS.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <View key={label} style={[styles.step, { gap: theme.spacing.xs }]}>
            <View
              style={[
                styles.stepBar,
                {
                  backgroundColor: done || active ? theme.colors.accent : theme.colors.surfaceSunken,
                  opacity: active ? 0.55 : 1,
                },
              ]}
            />
            <Text variant="captionStrong" tone={done || active ? 'accent' : 'faint'}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function AudioPlayback({ uri, fallbackDurationMs }: { uri: string; fallbackDurationMs: number }) {
  const theme = useTheme();
  // The hook creates the player and releases it on unmount.
  const player = useAudioPlayer({ uri });
  const status = useAudioPlayerStatus(player);
  const [trackWidth, setTrackWidth] = useState(0);

  const duration = status.duration > 0 ? status.duration : fallbackDurationMs / 1000;
  const fraction = duration > 0 ? Math.min(1, status.currentTime / duration) : 0;

  const toggle = useCallback(async () => {
    if (status.playing) {
      player.pause();
      return;
    }
    // Loudspeaker, and audible with the silent switch on — see audioSession.
    await prepareForPlayback();
    // Restart once playback has reached the end.
    if (status.didJustFinish || fraction >= 1) void player.seekTo(0);
    player.play();
  }, [player, status.playing, status.didJustFinish, fraction]);

  const seek = useCallback(
    (x: number) => {
      if (trackWidth <= 0 || duration <= 0) return;
      void player.seekTo(Math.max(0, Math.min(1, x / trackWidth)) * duration);
    },
    [player, trackWidth, duration],
  );

  const [progress] = useState(() => new Animated.Value(fraction));
  useEffect(() => {
    Animated.timing(progress, { toValue: fraction, duration: 250, useNativeDriver: false }).start();
  }, [progress, fraction]);

  return (
    <Card variant="raised">
      <View style={styles.playRow}>
        <PressableScale
          onPress={toggle}
          disabled={!status.isLoaded}
          pressedScale={0.9}
          accessibilityRole="button"
          accessibilityLabel={status.playing ? 'Pause' : 'Play recording'}
          style={[
            styles.playButton,
            { backgroundColor: theme.colors.ink, opacity: status.isLoaded ? 1 : 0.4 },
          ]}>
          <Glyph name={status.playing ? 'pause' : 'play'} color={theme.colors.background} size={18} />
        </PressableScale>

        <View style={[styles.fill, { gap: theme.spacing.sm }]}>
          <Pressable
            onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
            onPress={(e) => seek(e.nativeEvent.locationX)}
            accessibilityRole="adjustable"
            accessibilityLabel="Playback position"
            accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(status.currentTime) }}
            hitSlop={{ top: 14, bottom: 14 }}
            style={styles.trackHit}>
            <View style={[styles.track, { backgroundColor: theme.colors.surfaceSunken }]}>
              <Animated.View
                style={[
                  styles.trackFill,
                  {
                    backgroundColor: theme.colors.accent,
                    width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                  },
                ]}
              />
            </View>
          </Pressable>
          <View style={styles.timeRow}>
            <Text variant="caption" tone="muted" style={styles.tabular}>
              {formatDuration(status.currentTime * 1000)}
            </Text>
            <Text variant="caption" tone="faint" style={styles.tabular}>
              {formatDuration(duration * 1000)}
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  voiceHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  moodDot: { width: 10, height: 10, borderRadius: 5 },
  tryToday: { padding: 12, gap: 4 },
  meter: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  meterBar: { width: 5, borderRadius: 2 },
  stepper: { flexDirection: 'row', gap: 8 },
  step: { flex: 1 },
  stepBar: { height: 4, borderRadius: 2 },
  playRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  playButton: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  trackHit: { justifyContent: 'center', height: 20 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 2 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  tabular: { fontVariant: ['tabular-nums'] },
});
