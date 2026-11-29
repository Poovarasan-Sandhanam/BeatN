import type { Mood } from '../../domain/entry/JournalEntry';

/**
 * One kind line under the greeting, changing once a day.
 *
 * Not advice and not cheerleading: a journal that tells you to "stay
 * positive!" after a hard entry is a journal you stop opening. After a heavy
 * entry the line comes from a gentler set that makes room for the day rather
 * than arguing with it.
 */

const EVERYDAY = [
  'Whatever today holds, you can set it down here.',
  'A minute of talking can make a day feel lighter.',
  'Small days count too.',
  'You don’t need the right words. Just your own.',
  'Notice one good thing. It’s usually there.',
  'This is a quiet place, just for you.',
  'Say it out loud, then let it rest.',
  'Every entry is a kindness to future you.',
  'Nothing here needs to be perfect.',
  'You’re allowed to take it slowly.',
  'How you feel is worth a minute.',
  'Showing up is the whole trick.',
  'Today is a fresh page.',
  'Breathe out. You’re doing better than you think.',
] as const;

const GENTLE = [
  'Hard days count too. You showed up.',
  'Be as kind to yourself as you would be to a friend.',
  'Heavy feelings pass, even when it doesn’t feel like it.',
  'You don’t have to fix it all today.',
  'One slow breath is a good place to start.',
  'It’s okay not to be okay. Say it here.',
  'Rest is not falling behind.',
] as const;

const HEAVY: ReadonlySet<Mood> = new Set<Mood>(['sad', 'stressed', 'tired']);

/** True when the mood calls for a softer touch, not a pep talk. */
export function isHeavyMood(mood: Mood | null | undefined): boolean {
  return mood != null && HEAVY.has(mood);
}

/** Days since a fixed epoch, in local time — the same line all day, a new one tomorrow. */
function dayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

export function kindWordsFor(date: Date, latestMood: Mood | null | undefined): string {
  const set = isHeavyMood(latestMood) ? GENTLE : EVERYDAY;
  return set[dayNumber(date) % set.length];
}
