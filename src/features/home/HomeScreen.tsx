import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import Animated, { FadeIn as Enter, FadeInDown, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { JournalEntry } from '../../domain/entry/JournalEntry';
import { useServices } from '../../services/ServiceProvider';
import { formatDuration } from '../../shared/format';
import { useTheme } from '../../shared/theme';
import { LIFT_GLOW, withAlpha } from '../../shared/theme/color';
import {
  Aurora,
  Button,
  Chip,
  CountUp,
  FadeIn,
  Glyph,
  GlowOrb,
  IconButton,
  PressableScale,
  Skeleton,
  Text,
} from '../../shared/ui';
import { useDrift } from '../../shared/ui/Aurora';
import { describeStatus, formatClockTime, formatEntryDate, isSilent, previewOf } from './entryStatus';
import { computeInsights, formatLongDate, greetingFor, groupByDay } from './journalInsights';
import { isHeavyMood, kindWordsFor } from './kindWords';
import { moodLook } from './mood';

/** A heavy entry this recent still shapes the home screen's tone. */
const HEAVY_WINDOW_MS = 36 * 60 * 60 * 1000;

export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const services = useServices();
  const insets = useSafeAreaInsets();

  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // When the list was read — "recent" is measured from here, keeping render pure.
  const [loadedAt, setLoadedAt] = useState(0);

  // `isCancelled` lets the effect drop a result that arrived after unmount.
  const load = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      if (!services) return;
      const next = await services.journal.list();
      if (isCancelled()) return;
      // No LayoutAnimation here: on the new architecture it crashed the app
      // (SIGSEGV in UIManager::animationTick) when a new entry arrived while
      // the record screen was closing. New cards fade in via FadeIn instead.
      setEntries(next);
      setLoadedAt(Date.now());
    },
    [services],
  );

  // `revision` ticks whenever a job settles or the user saves or deletes an
  // entry, so the list stays current without polling the database.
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

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const sections = useMemo(() => groupByDay(entries ?? []), [entries]);
  const insights = useMemo(() => computeInsights(entries ?? []), [entries]);
  const record = useCallback(() => router.push('/record'), [router]);
  const breathe = useCallback(() => router.push('/breathe'), [router]);

  // The latest mood sets the tone. After a heavy entry the light turns warm
  // and hopeful rather than mirroring the low mood back.
  const latest = entries?.[0];
  const latestMood = latest?.mood?.value ?? null;
  const heavy = latest != null && isHeavyMood(latestMood) && loadedAt - latest.createdAt < HEAVY_WINDOW_MS;
  const tint = heavy
    ? LIFT_GLOW
    : latestMood && latestMood !== 'unknown'
      ? moodLook(latestMood, theme.isDark).color
      : undefined;

  const header = (
    <View style={{ gap: theme.spacing.xs, paddingTop: insets.top + theme.spacing.lg }}>
      <View style={styles.headerRow}>
        <Text variant="label" tone="faint">
          {formatLongDate()}
        </Text>
        {/* Privacy policy and support, inside the app (App Review 5.1.1). */}
        <IconButton icon="info" accessibilityLabel="About BeatN, privacy and support" onPress={() => router.push('/about')} />
      </View>
      {/* Long-press opens developer tools — in development builds only. A
          release build has no hidden features (App Review guideline 2.3.1). */}
      <Pressable
        onLongPress={__DEV__ ? () => router.push('/dev') : undefined}
        delayLongPress={800}
        accessibilityRole="header"
        accessibilityLabel={greetingFor()}>
        <Greeting text={greetingFor()} />
      </Pressable>
      <Animated.View entering={Enter.duration(900).delay(450)}>
        <Text variant="body" tone="muted" style={{ fontStyle: 'italic' }}>
          {kindWordsFor(new Date(), heavy ? latestMood : null)}
        </Text>
      </Animated.View>
    </View>
  );

  if (!services || entries === null) {
    return (
      <View style={[styles.fill, { backgroundColor: theme.colors.background, paddingHorizontal: theme.spacing.xl }]}>
        <Aurora />
        {header}
        <View style={{ gap: theme.spacing.md, marginTop: theme.spacing.xxl }} accessibilityLabel="Opening your journal">
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={{
                gap: theme.spacing.sm,
                padding: theme.spacing.lg,
                borderRadius: theme.radius.lg,
                backgroundColor: theme.colors.surface,
              }}>
              <Skeleton width="40%" height={12} />
              <Skeleton height={16} />
              <Skeleton width="75%" height={16} />
            </View>
          ))}
        </View>
      </View>
    );
  }

  if (entries.length === 0) {
    return <EmptyJournal header={header} onRecord={record} onBreathe={breathe} />;
  }

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      <Aurora tint={tint} />
      <SectionList
        sections={sections}
        keyExtractor={(entry) => entry.id}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.xl,
          paddingBottom: insets.bottom + 120,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.inkFaint} />
        }
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.xl, marginBottom: theme.spacing.sm }}>
            {header}
            <FadeIn delay={60} style={{ gap: theme.spacing.sm }}>
              {heavy && <SlowMinuteCard onPress={breathe} />}
              <PressableScale
                onPress={() => router.push('/insights')}
                accessibilityRole="button"
                accessibilityHint="Opens Insights"
                style={[styles.stats, { gap: theme.spacing.sm }]}>
                <StatTile value={insights.streakDays} label="day streak" />
                <StatTile value={insights.thisWeek} label="this week" />
                {/* Under a minute in total reads as "<1", not a discouraging zero. */}
                <StatTile
                  value={insights.totalMinutes === 0 && entries.length > 0 ? '<1' : insights.totalMinutes}
                  label={insights.totalMinutes === 1 ? 'minute' : 'minutes'}
                />
              </PressableScale>
              <PressableScale
                onPress={() => router.push('/insights')}
                accessibilityRole="button"
                accessibilityLabel="Your patterns. See how your days and weeks have been."
                style={[
                  styles.insightsLink,
                  {
                    backgroundColor: theme.colors.accentSoft,
                    borderRadius: theme.radius.md,
                    padding: theme.spacing.md,
                  },
                ]}>
                <View style={styles.fill}>
                  <Text variant="bodyStrong" tone="accent">
                    Your patterns
                  </Text>
                  <Text variant="caption" tone="muted">
                    How your days, weeks and months have been
                  </Text>
                </View>
                <View style={{ transform: [{ scaleX: -1 }] }}>
                  <Glyph name="back" color={theme.colors.accent} size={14} />
                </View>
              </PressableScale>
              {!heavy && (
                <Pressable
                  onPress={breathe}
                  accessibilityRole="button"
                  accessibilityLabel="Take a slow minute. A one-minute breathing reset."
                  hitSlop={8}
                  style={styles.breatheLink}>
                  <BreathDot />
                  <Text variant="captionStrong" tone="muted">
                    Take a slow minute
                  </Text>
                </Pressable>
              )}
            </FadeIn>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text
            variant="label"
            tone="muted"
            style={{ marginTop: theme.spacing.xl, marginBottom: theme.spacing.md }}
            accessibilityRole="header">
            {section.title}
          </Text>
        )}
        ItemSeparatorComponent={() => <View style={{ height: theme.spacing.md }} />}
        renderItem={({ item, index, section }) => (
          <FadeIn delay={Math.min(sections.indexOf(section) * 3 + index, 8) * theme.motion.stagger + 100}>
            <EntryCard entry={item} onPress={() => router.push(`/entry/${item.id}`)} />
          </FadeIn>
        )}
      />

      <View
        pointerEvents="box-none"
        style={[styles.dock, { paddingBottom: insets.bottom + theme.spacing.lg }]}>
        <RecordFab onPress={record} />
      </View>
    </View>
  );
}

function StatTile({ value, label }: { value: number | string; label: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${value} ${label}`}
      style={[
        styles.stat,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.md,
          padding: theme.spacing.md,
        },
      ]}>
      <CountUp variant="numeric" value={value} />
      <Text variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function EntryCard({ entry, onPress }: { entry: JournalEntry; onPress: () => void }) {
  const theme = useTheme();
  const status = describeStatus(entry.processingState);
  const preview = previewOf(entry);
  const title = entry.reflection?.title?.trim();
  const mood = entry.mood && entry.mood.value !== 'unknown' ? moodLook(entry.mood.value, theme.isDark) : null;

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${formatEntryDate(entry.createdAt)} at ${formatClockTime(entry.createdAt)}. ${title ?? ''} ${status.label}`}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.lg,
          padding: theme.spacing.lg,
          gap: theme.spacing.sm,
          boxShadow: `0 2px 10px ${theme.colors.shadow}`,
        },
      ]}>
      <View style={styles.row}>
        <Text variant="captionStrong" tone="muted">
          {formatClockTime(entry.createdAt)}
        </Text>
        <Text variant="caption" tone="faint">
          {formatDuration(entry.audio.durationMs)}
        </Text>
      </View>

      {title ? (
        <Text variant="title" numberOfLines={2}>
          {title}
        </Text>
      ) : null}

      {preview ? (
        <Text variant={title ? 'body' : 'excerpt'} tone={title ? 'muted' : 'default'} numberOfLines={2}>
          {preview}
        </Text>
      ) : (
        <Text variant="excerpt" tone="faint">
          {isSilent(entry) ? 'No speech picked up' : 'Listening back to what you said…'}
        </Text>
      )}

      {(status.busy || entry.processingState === 'failed' || mood || entry.topics.length > 0) && (
        <View style={[styles.chips, { marginTop: theme.spacing.xs }]}>
          {status.busy && <BusyChip label={status.label} />}
          {entry.processingState === 'failed' && <Chip label={status.label} tone="danger" />}
          {mood && <Chip label={mood.label} dot={mood.color} />}
          {!status.busy &&
            entry.topics.slice(0, 2).map((topic) => <Chip key={topic.name} label={topic.name} />)}
        </View>
      )}
    </PressableScale>
  );
}

/** A chip with a spinner: work is happening, nothing is wrong. */
function BusyChip({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={[styles.busyChip, { backgroundColor: theme.colors.accentSoft, borderRadius: theme.radius.pill }]}>
      <BreathDot color={theme.colors.accent} />
      <Text variant="captionStrong" tone="accent">
        {label}
      </Text>
    </View>
  );
}

function RecordFab({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <View>
      <FabGlow color={theme.colors.recording} />
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="New entry"
        accessibilityHint="Opens the recorder"
        pressedScale={0.94}
        style={[
          styles.fab,
          {
            backgroundColor: theme.colors.ink,
            borderRadius: theme.radius.pill,
            boxShadow: `0 10px 30px ${theme.colors.shadow}`,
          },
        ]}>
        <View style={[styles.fabIcon, { backgroundColor: theme.colors.recording }]}>
          <Glyph name="mic" color="#FFFFFF" size={18} />
        </View>
        <Text variant="bodyStrong" style={{ color: theme.colors.background }}>
          New entry
        </Text>
      </PressableScale>
    </View>
  );
}

/** A warm light under the record button, breathing slowly: it's here when you're ready. */
function FabGlow({ color }: { color: string }) {
  const phase = useDrift(6_000, false);
  const style = useAnimatedStyle(() => {
    const b = Math.sin(phase.value * Math.PI * 2) * 0.5 + 0.5;
    return { opacity: 0.35 + b * 0.4, transform: [{ scaleX: 1 + b * 0.08 }, { scaleY: 1 + b * 0.2 }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.fabGlow,
        {
          experimental_backgroundImage: `radial-gradient(ellipse at center, ${withAlpha(color, 0.45)} 0%, ${withAlpha(color, 0)} 70%)`,
        },
        style,
      ]}
    />
  );
}

/** The greeting arrives a word at a time, like someone saying it. */
function Greeting({ text }: { text: string }) {
  const words = text.split(' ');
  return (
    <View style={styles.greeting} importantForAccessibility="no-hide-descendants">
      {words.map((word, i) => (
        <Animated.View
          key={`${word}-${i}`}
          entering={FadeInDown.duration(700)
            .delay(80 + i * 140)
            .springify()
            .damping(18)}>
          <Text variant="hero">
            {word}
            {i < words.length - 1 ? ' ' : ''}
          </Text>
        </Animated.View>
      ))}
    </View>
  );
}

/** A small dot that breathes — "something is quietly happening", without a spinner's urgency. */
function BreathDot({ color }: { color?: string }) {
  const phase = useDrift(2_400, false);
  const style = useAnimatedStyle(() => {
    const b = Math.sin(phase.value * Math.PI * 2) * 0.5 + 0.5;
    return { opacity: 0.45 + b * 0.55, transform: [{ scale: 0.8 + b * 0.4 }] };
  });
  return (
    <Animated.View
      style={[styles.breathDot, { backgroundColor: color ?? LIFT_GLOW }, style]}
      accessibilityElementsHidden
    />
  );
}

/** Shown after a heavy entry: an offer, never a nudge. */
function SlowMinuteCard({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="That sounded like a heavy one. Take a slow minute — a one-minute breathing reset."
      style={[
        styles.slowCard,
        {
          backgroundColor: withAlpha(LIFT_GLOW, theme.isDark ? 0.16 : 0.22),
          borderRadius: theme.radius.md,
          padding: theme.spacing.md,
        },
      ]}>
      <BreathDot />
      <View style={styles.fill}>
        <Text variant="bodyStrong">Heavy day? Take a slow minute.</Text>
        <Text variant="caption" tone="muted">
          Breathe with a light for one minute.
        </Text>
      </View>
      <View style={{ transform: [{ scaleX: -1 }] }}>
        <Glyph name="back" color={theme.colors.inkMuted} size={14} />
      </View>
    </PressableScale>
  );
}

const PROMPTS = [
  'What took up most of your head today?',
  'One thing that went better than expected.',
  'Something you keep putting off — and why.',
];

function EmptyJournal({
  header,
  onRecord,
  onBreathe,
}: {
  header: ReactNode;
  onRecord: () => void;
  onBreathe: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.fill,
        {
          backgroundColor: theme.colors.background,
          paddingHorizontal: theme.spacing.xl,
          paddingBottom: insets.bottom + theme.spacing.xl,
        },
      ]}>
      <Aurora />
      {header}
      <View style={[styles.fill, { justifyContent: 'center', gap: theme.spacing.xl }]}>
        <FadeIn style={{ alignItems: 'center', paddingVertical: theme.spacing.xl }}>
          <GlowOrb size={72} color={theme.colors.accent} idle>
            <View style={[styles.ringCore, { backgroundColor: theme.colors.accent }]}>
              <Glyph name="mic" color={theme.colors.onAccent} size={28} />
            </View>
          </GlowOrb>
        </FadeIn>
        <FadeIn delay={120} style={{ gap: theme.spacing.sm }}>
          <Text variant="display" align="center">
            Say what’s on your mind.
          </Text>
          <Text variant="body" tone="muted" align="center">
            Talk for a minute. BeatN writes it down and reflects it back — without anything
            leaving this phone.
          </Text>
        </FadeIn>
        <FadeIn delay={220} style={{ gap: theme.spacing.sm }}>
          {PROMPTS.map((prompt) => (
            <View
              key={prompt}
              style={{
                paddingVertical: theme.spacing.md,
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radius.md,
                backgroundColor: theme.colors.surface,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: theme.colors.border,
              }}>
              <Text variant="body" tone="muted" style={{ fontStyle: 'italic' }}>
                “{prompt}”
              </Text>
            </View>
          ))}
        </FadeIn>
      </View>
      <FadeIn delay={320} style={{ gap: theme.spacing.xs }}>
        <Button label="Record your first entry" icon="mic" size="large" onPress={onRecord} />
        <Button label="Or take a slow minute first" variant="ghost" onPress={onBreathe} />
      </FadeIn>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stats: { flexDirection: 'row' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  insightsLink: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stat: { flex: 1, borderWidth: StyleSheet.hairlineWidth, gap: 2 },
  busyChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4 },
  breathDot: { width: 8, height: 8, borderRadius: 4 },
  breatheLink: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 4 },
  slowCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  greeting: { flexDirection: 'row', flexWrap: 'wrap' },
  fabGlow: { position: 'absolute', left: -40, right: -40, top: -26, bottom: -34 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 8,
    paddingRight: 24,
    paddingVertical: 8,
  },
  fabIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  ringCore: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
});
